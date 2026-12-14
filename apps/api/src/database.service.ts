import { Injectable, type OnApplicationShutdown } from "@nestjs/common";
import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { appConfig } from "./config";

@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  private readonly pool = new Pool({ connectionString: appConfig.databaseUrl });

  query<Row extends QueryResultRow>(sql: string, params: unknown[] = []) {
    return this.pool.query<Row>(sql, params);
  }

  async transaction<T>(operation: (client: PoolClient) => Promise<T>) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await operation(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async check(): Promise<void> {
    await this.pool
      .query("SELECT 1 FROM pg_extension WHERE extname = 'postgis'")
      .then((result) => {
        if (result.rowCount !== 1)
          throw new Error("PostGIS extension is not enabled");
      });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
