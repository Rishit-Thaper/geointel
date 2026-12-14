import {
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import { Queue, Worker } from "bullmq";
import Redis from "ioredis";
import { appConfig } from "../config";
import { DatabaseService } from "../database.service";
import { EnterprisesService } from "../enterprises/enterprises.service";
import { AnalysisService, type SpatialCheck } from "./analysis.service";

export type AnalysisResult = Awaited<ReturnType<AnalysisService["run"]>>;

export interface JobStatus {
  id: string;
  status: "queued" | "running" | "completed" | "failed";
  result: AnalysisResult | null;
  error: string | null;
}

interface ClaimedJob {
  account_id: string;
  enterprise_id: string;
  source_dataset_id: string;
  target_dataset_id: string;
  spatial_check: SpatialCheck;
  attempt_count: number;
}

const queueName = "spatial-analysis";
const maxAttempts = 3;
const failedMessage = "Analysis could not finish. Try running it again.";

@Injectable()
export class AnalysisJobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AnalysisJobsService.name);
  private producer?: Redis;
  private consumer?: Redis;
  private queue?: Queue<{ runId: string }>;
  private worker?: Worker<{ runId: string }>;
  private recoveryTimer?: NodeJS.Timeout;
  private recovery?: Promise<void>;
  private recoveryNeeded = false;
  private shuttingDown = false;

  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(EnterprisesService)
    private readonly enterprises: EnterprisesService,
    @Inject(AnalysisService) private readonly analysis: AnalysisService,
  ) {}

  onModuleInit() {
    if (!appConfig.redisUrl) return;
    this.producer = new Redis(appConfig.redisUrl, {
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      commandTimeout: 3000,
    });
    this.consumer = new Redis(appConfig.redisUrl, {
      maxRetriesPerRequest: null,
    });
    this.producer.on("error", () =>
      this.logger.warn("Redis producer unavailable"),
    );
    this.consumer.on("error", () =>
      this.logger.warn("Redis worker connection unavailable"),
    );

    const prefix = appConfig.redisPrefix;
    this.queue = new Queue(queueName, {
      prefix,
      connection: this.producer,
      defaultJobOptions: {
        attempts: maxAttempts,
        backoff: { type: "exponential", delay: 1000 },
        removeOnComplete: true,
        removeOnFail: true,
      },
    });
    this.queue.on("error", () =>
      this.logger.warn("Analysis queue unavailable"),
    );
    this.worker = new Worker(queueName, (job) => this.process(job.data.runId), {
      prefix,
      connection: this.consumer,
      concurrency: 1,
    });
    this.worker.on("error", () =>
      this.logger.warn("Analysis worker encountered an error"),
    );
    this.producer.on("ready", () => {
      this.recoveryNeeded = true;
      this.recover();
    });
    this.recoveryTimer = setInterval(() => this.recover(), 15_000);
    this.recoveryTimer.unref();
  }

  async onModuleDestroy() {
    this.shuttingDown = true;
    clearInterval(this.recoveryTimer);
    await this.recovery;
    try {
      await Promise.all([this.worker?.close(), this.queue?.close()]);
    } finally {
      this.producer?.disconnect();
      this.consumer?.disconnect();
    }
  }

  async submit(
    account: string,
    enterprise: string,
    source: string,
    target: string,
    check: SpatialCheck,
  ) {
    if (!this.queue) {
      const result = await this.analysis.run(
        account,
        enterprise,
        source,
        target,
        check,
      );
      return { status: "completed" as const, result };
    }
    const job = await this.db.transaction(async (client) => {
      await this.enterprises.requireRole(client, account, enterprise);
      await this.analysis.datasetPair(client, enterprise, source, target);
      const {
        rows: [row],
      } = await client.query<JobStatus>(
        `INSERT INTO analysis_jobs (account_id, enterprise_id, source_dataset_id, target_dataset_id, spatial_check)
         VALUES ($1, $2, $3, $4, $5) RETURNING id, status, result, error`,
        [account, enterprise, source, target, JSON.stringify(check)],
      );
      return row;
    });
    // The committed row lets the worker recover the request if Redis is offline.
    await this.enqueue(job.id);
    return job;
  }

  status(account: string, enterprise: string, id: string) {
    return this.db.transaction(async (client) => {
      await this.enterprises.requireRole(client, account, enterprise);
      const {
        rows: [job],
      } = await client.query<JobStatus>(
        `SELECT id, status, result, error FROM analysis_jobs
         WHERE id = $1 AND enterprise_id = $2 AND account_id = $3`,
        [id, enterprise, account],
      );
      if (!job) throw new NotFoundException("Analysis run not found");
      return job;
    });
  }

  private async enqueue(id: string) {
    if (this.shuttingDown) return;
    if (this.producer?.status !== "ready") {
      this.recoveryNeeded = true;
      return;
    }
    try {
      await this.queue?.add("check", { runId: id }, { jobId: id });
    } catch {
      this.recoveryNeeded = true;
      this.logger.warn("Could not enqueue analysis. Recovery will retry.");
    }
  }

  private recover() {
    if (
      this.recovery ||
      !this.recoveryNeeded ||
      this.shuttingDown ||
      this.producer?.status !== "ready"
    )
      return;
    this.recoveryNeeded = false;
    this.recovery = this.db
      .query<{ id: string; ready: boolean }>(
        `SELECT id, (status = 'queued' OR updated_at < now() - interval '30 seconds') AS ready
       FROM analysis_jobs WHERE status IN ('queued', 'running')
       ORDER BY updated_at LIMIT 100`,
      )
      .then(async ({ rows }) => {
        if (rows.length) this.recoveryNeeded = true;
        for (const { id, ready } of rows) {
          if (ready) await this.enqueue(id);
        }
      })
      .catch(() => {
        this.recoveryNeeded = true;
        this.logger.warn("Could not recover pending analysis runs");
      })
      .finally(() => {
        this.recovery = undefined;
      });
  }

  private async process(id: string) {
    this.recoveryNeeded = true;
    const {
      rows: [job],
    } = await this.db.query<ClaimedJob>(
      `UPDATE analysis_jobs SET status = 'running', attempt_count = attempt_count + 1, updated_at = now()
       WHERE id = $1 AND status IN ('queued', 'running') AND attempt_count < $2
       RETURNING account_id, enterprise_id, source_dataset_id, target_dataset_id, spatial_check, attempt_count`,
      [id, maxAttempts],
    );
    if (!job) {
      await this.db.query(
        `UPDATE analysis_jobs SET status = 'failed', error = $2, updated_at = now()
         WHERE id = $1 AND status IN ('queued', 'running') AND attempt_count >= $3
           AND updated_at < now() - interval '30 seconds'`,
        [id, failedMessage, maxAttempts],
      );
      return;
    }
    try {
      const result = await this.analysis.run(
        job.account_id,
        job.enterprise_id,
        job.source_dataset_id,
        job.target_dataset_id,
        job.spatial_check,
      );
      await this.db.query(
        `UPDATE analysis_jobs SET status = 'completed', result = $3, updated_at = now()
         WHERE id = $1 AND attempt_count = $2 AND status = 'running'`,
        [id, job.attempt_count, JSON.stringify(result)],
      );
    } catch (failure) {
      const expected =
        failure instanceof HttpException && failure.getStatus() < 500;
      if (!expected && job.attempt_count < maxAttempts) {
        await this.db.query(
          `UPDATE analysis_jobs SET status = 'queued', updated_at = now()
           WHERE id = $1 AND attempt_count = $2 AND status = 'running'`,
          [id, job.attempt_count],
        );
        throw new Error("Transient analysis failure");
      }
      await this.db.query(
        `UPDATE analysis_jobs SET status = 'failed', error = $3, updated_at = now()
         WHERE id = $1 AND attempt_count = $2 AND status = 'running'`,
        [id, job.attempt_count, expected ? failure.message : failedMessage],
      );
    }
  }
}
