import {
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import type { PoolClient } from "pg";
import { DatabaseService } from "../database.service";
import { EnterprisesService } from "../enterprises/enterprises.service";
import { type ReportMatch, reportCsv } from "./analysis-report";

export type SpatialCheck =
  | { operation: "intersection" }
  | { operation: "proximity"; distanceMeters: number };

const referenceLimit = 20;

function spatialPredicate(check: SpatialCheck) {
  return check.operation === "proximity"
    ? "ST_DWithin(target.geom::geography, source.geom::geography, $3)"
    : "ST_Intersects(target.geom, source.geom)";
}

function queryTimedOut(error: unknown) {
  return (
    error &&
    typeof error === "object" &&
    "code" in error &&
    error.code === "57014"
  );
}

export interface AnalysisSessionSummary {
  id: string;
  name: string;
  created_at: Date;
  operation: string;
}

export interface SavedAnalysisSession {
  id: string;
  name: string;
  created_at: Date;
  result: unknown;
}

@Injectable()
export class AnalysisService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(EnterprisesService)
    private readonly enterprises: EnterprisesService,
  ) {}

  sessions(accountId: string, enterpriseId: string) {
    return this.db.transaction(async (client) => {
      await this.enterprises.requireRole(client, accountId, enterpriseId);
      const { rows } = await client.query<AnalysisSessionSummary>(
        `SELECT id, name, created_at, result->>'operation' AS operation
         FROM analysis_sessions WHERE enterprise_id = $1 ORDER BY created_at DESC, id DESC`,
        [enterpriseId],
      );
      return rows;
    });
  }

  session(accountId: string, enterpriseId: string, id: string) {
    return this.db.transaction(async (client) => {
      await this.enterprises.requireRole(client, accountId, enterpriseId);
      const {
        rows: [session],
      } = await client.query<SavedAnalysisSession>(
        "SELECT id, name, created_at, result FROM analysis_sessions WHERE enterprise_id = $1 AND id = $2",
        [enterpriseId, id],
      );
      if (!session) throw new NotFoundException("Analysis session not found");
      return session;
    });
  }

  async save(
    accountId: string,
    enterpriseId: string,
    sourceId: string,
    targetId: string,
    check: SpatialCheck,
    name: string,
  ) {
    const result = await this.run(
      accountId,
      enterpriseId,
      sourceId,
      targetId,
      check,
    );
    return this.db.transaction(async (client) => {
      await this.enterprises.requireRole(client, accountId, enterpriseId);
      const {
        rows: [session],
      } = await client.query<SavedAnalysisSession>(
        "INSERT INTO analysis_sessions (enterprise_id, name, result) VALUES ($1, $2, $3) RETURNING id, name, created_at, result",
        [enterpriseId, name, JSON.stringify(result)],
      );
      return session;
    });
  }
  run(
    accountId: string,
    enterpriseId: string,
    sourceId: string,
    targetId: string,
    check: SpatialCheck,
  ) {
    return this.db.transaction(async (client) => {
      await this.enterprises.requireRole(client, accountId, enterpriseId);
      return this.runForDatasets(
        client,
        enterpriseId,
        sourceId,
        targetId,
        check,
      );
    });
  }

  report(
    accountId: string,
    enterpriseId: string,
    sourceId: string,
    targetId: string,
    check: SpatialCheck,
  ) {
    return this.db.transaction(async (client) => {
      await this.enterprises.requireRole(client, accountId, enterpriseId);
      const [source, target] = await this.datasetPair(
        client,
        enterpriseId,
        sourceId,
        targetId,
      );
      const threshold =
        check.operation === "proximity" ? check.distanceMeters : null;
      const distance =
        threshold === null
          ? "NULL::double precision"
          : "round(ST_Distance(source.geom::geography, target.geom::geography)::numeric, 2)::double precision";
      const enterpriseParam = threshold === null ? "$3" : "$4";
      await client.query("SET LOCAL statement_timeout = '8s'");
      try {
        const { rows } = await client.query<ReportMatch>(
          `SELECT jsonb_build_object('id', source.id, 'ordinal', source.ordinal, 'properties', source.properties) AS source,
                  jsonb_build_object('id', target.id, 'ordinal', target.ordinal, 'properties', target.properties) AS reference,
                  ${distance} AS distance_m,
                  COALESCE(NULLIF(source.properties->>'site_code', ''), saved_site.site_code) AS site_code
           FROM features source JOIN features target ON ${spatialPredicate(check)}
           LEFT JOIN coordinate_sites saved_site ON saved_site.enterprise_id = ${enterpriseParam}
             AND saved_site.id = CASE
               WHEN (source.properties->>'site_id') ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
               THEN (source.properties->>'site_id')::uuid
             END
           WHERE source.dataset_id = $1 AND target.dataset_id = $2
           ORDER BY source.ordinal, target.ordinal LIMIT 100001`,
          threshold === null
            ? [sourceId, targetId, enterpriseId]
            : [sourceId, targetId, threshold, enterpriseId],
        );
        if (rows.length > 100000)
          throw new UnprocessableEntityException(
            "Report exceeds 100,000 matches. Use smaller datasets or a shorter distance.",
          );
        return reportCsv(
          source.name,
          target.name,
          check.operation,
          threshold,
          rows,
        );
      } catch (error) {
        if (queryTimedOut(error))
          throw new UnprocessableEntityException(
            "Report timed out. Try smaller datasets or a shorter distance.",
          );
        throw error;
      }
    });
  }

  private async datasetPair(
    client: PoolClient,
    enterpriseId: string,
    sourceId: string,
    targetId: string,
  ) {
    const { rows } = await client.query<{
      id: string;
      name: string;
      feature_count: number;
    }>(
      "SELECT id, name, feature_count FROM datasets WHERE enterprise_id = $1 AND id IN ($2, $3)",
      [enterpriseId, sourceId, targetId],
    );
    const source = rows.find((dataset) => dataset.id === sourceId);
    const target = rows.find((dataset) => dataset.id === targetId);
    if (!source || !target) throw new NotFoundException("Dataset not found");
    return [source, target] as const;
  }

  async runForDatasets(
    client: PoolClient,
    enterpriseId: string,
    sourceId: string,
    targetId: string,
    check: SpatialCheck,
    scenarioId?: string,
  ) {
    const [source] = await this.datasetPair(
      client,
      enterpriseId,
      sourceId,
      targetId,
    );
    const proximity = check.operation === "proximity";
    const predicate = spatialPredicate(check);
    const params = proximity
      ? [sourceId, targetId, check.distanceMeters]
      : [sourceId, targetId];
    const input = scenarioId
      ? `(SELECT f.id, f.ordinal, f.dataset_id, COALESCE(m.geom, f.geom) AS geom
              FROM features f LEFT JOIN scenario_moves m
              ON m.feature_id = f.id AND m.scenario_id = $${params.length + 1}
              WHERE f.dataset_id = $1)`
      : "features";
    await client.query("SET LOCAL statement_timeout = '8s'");
    try {
      const { rows } = await client.query<{
        id: string;
        reference_ids: string[];
      }>(
        `SELECT source.id, matches.reference_ids
          FROM ${input} source
          CROSS JOIN LATERAL (
            SELECT array_agg(hit.id ORDER BY hit.ordinal) AS reference_ids
            FROM (
              SELECT target.id, target.ordinal
              FROM features target
              WHERE target.dataset_id = $2 AND ${predicate}
              ORDER BY target.ordinal
              LIMIT ${referenceLimit + 1}
            ) hit
          ) matches
          WHERE source.dataset_id = $1
            AND matches.reference_ids IS NOT NULL
          ORDER BY source.ordinal`,
        scenarioId ? [...params, scenarioId] : params,
      );
      return {
        ...check,
        sourceDatasetId: sourceId,
        targetDatasetId: targetId,
        total: source.feature_count,
        matchedFeatureIds: rows.map((row) => row.id),
        matches: rows.map((row) => ({
          sourceFeatureId: row.id,
          referenceFeatureIds: row.reference_ids.slice(0, referenceLimit),
          hasMoreReferences: row.reference_ids.length > referenceLimit,
        })),
      };
    } catch (error) {
      if (queryTimedOut(error)) {
        throw new UnprocessableEntityException(
          "Analysis timed out. Try smaller datasets or a shorter distance.",
        );
      }
      throw error;
    }
  }
}
