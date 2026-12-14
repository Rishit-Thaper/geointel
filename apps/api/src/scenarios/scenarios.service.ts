import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { PoolClient } from "pg";
import {
  AnalysisService,
  type SpatialCheck,
} from "../analysis/analysis.service";
import { DatabaseService } from "../database.service";
import { EnterprisesService } from "../enterprises/enterprises.service";
import { pointCsv, type ScenarioFeature } from "./export-dataset";

export interface Scenario {
  id: string;
  name: string;
  base_dataset_id: string;
}

@Injectable()
export class ScenariosService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(EnterprisesService)
    private readonly enterprises: EnterprisesService,
    @Inject(AnalysisService) private readonly analyses: AnalysisService,
  ) {}

  list(accountId: string, enterpriseId: string) {
    return this.db.transaction(async (client) => {
      await this.enterprises.requireRole(client, accountId, enterpriseId);
      const { rows } = await client.query<Scenario>(
        `SELECT s.id, s.name, s.base_dataset_id
        FROM scenarios s JOIN datasets d ON d.id = s.base_dataset_id
        WHERE d.enterprise_id = $1 ORDER BY s.created_at DESC, s.id`,
        [enterpriseId],
      );
      return rows;
    });
  }

  create(
    accountId: string,
    enterpriseId: string,
    datasetId: string,
    name: string,
  ) {
    return this.db.transaction(async (client) => {
      await this.enterprises.requireRole(client, accountId, enterpriseId);
      const {
        rows: [scenario],
      } = await client.query<Scenario>(
        `INSERT INTO scenarios (base_dataset_id, name)
        SELECT id, $3 FROM datasets WHERE enterprise_id = $1 AND id = $2
        RETURNING id, name, base_dataset_id`,
        [enterpriseId, datasetId, name],
      );
      if (!scenario) throw new NotFoundException("Dataset not found");
      return scenario;
    });
  }

  points(accountId: string, enterpriseId: string, scenarioId: string) {
    return this.db.transaction(async (client) => {
      const scenario = await this.lockScenario(
        client,
        accountId,
        enterpriseId,
        scenarioId,
      );
      return this.proposedFeatures(client, scenario);
    });
  }

  move(
    accountId: string,
    enterpriseId: string,
    scenarioId: string,
    featureId: string,
    longitude: number,
    latitude: number,
  ) {
    return this.db.transaction(async (client) => {
      const scenario = await this.lockScenario(
        client,
        accountId,
        enterpriseId,
        scenarioId,
        true,
      );
      const {
        rows: [feature],
      } = await client.query<{ type: string; unchanged: boolean }>(
        `SELECT GeometryType(geom) AS type, ST_Equals(geom, ST_SetSRID(ST_MakePoint($3, $4), 4326)) AS unchanged
         FROM features WHERE dataset_id = $1 AND id = $2`,
        [scenario.base_dataset_id, featureId, longitude, latitude],
      );
      if (!feature)
        throw new NotFoundException("Feature not found in this scenario");
      if (feature.type !== "POINT")
        throw new BadRequestException("Only point features can be moved");
      if (feature.unchanged) {
        await client.query(
          "DELETE FROM scenario_moves WHERE scenario_id = $1 AND feature_id = $2",
          [scenario.id, featureId],
        );
        return;
      }
      await client.query(
        `INSERT INTO scenario_moves (scenario_id, feature_id, geom)
        VALUES ($1, $2, ST_SetSRID(ST_MakePoint($3, $4), 4326))
        ON CONFLICT (scenario_id, feature_id) DO UPDATE SET geom = excluded.geom`,
        [scenario.id, featureId, longitude, latitude],
      );
    });
  }

  compare(
    accountId: string,
    enterpriseId: string,
    scenarioId: string,
    targetId: string,
    check: SpatialCheck,
  ) {
    return this.db.transaction(async (client) => {
      const scenario = await this.lockScenario(
        client,
        accountId,
        enterpriseId,
        scenarioId,
      );
      if (scenario.base_dataset_id === targetId)
        throw new BadRequestException(
          "Choose a reference dataset other than the base dataset",
        );
      const before = await this.analyses.runForDatasets(
        client,
        enterpriseId,
        scenario.base_dataset_id,
        targetId,
        check,
      );
      const after = await this.analyses.runForDatasets(
        client,
        enterpriseId,
        scenario.base_dataset_id,
        targetId,
        check,
        scenario.id,
      );
      return { before, after };
    });
  }

  export(
    accountId: string,
    enterpriseId: string,
    scenarioId: string,
    format: "csv" | "geojson",
  ) {
    return this.db.transaction(async (client) => {
      const scenario = await this.lockScenario(
        client,
        accountId,
        enterpriseId,
        scenarioId,
      );
      const data = await this.proposedFeatures(client, scenario);
      return format === "csv" ? pointCsv(data.features) : JSON.stringify(data);
    });
  }

  private async lockScenario(
    client: PoolClient,
    accountId: string,
    enterpriseId: string,
    scenarioId: string,
    write = false,
  ) {
    await this.enterprises.requireRole(client, accountId, enterpriseId);
    const {
      rows: [scenario],
    } = await client.query<Scenario>(
      `SELECT s.id, s.name, s.base_dataset_id
      FROM scenarios s JOIN datasets d ON d.id = s.base_dataset_id
      WHERE d.enterprise_id = $1 AND s.id = $2 FOR ${write ? "UPDATE" : "SHARE"} OF s`,
      [enterpriseId, scenarioId],
    );
    if (!scenario) throw new NotFoundException("Scenario not found");
    return scenario;
  }

  private async proposedFeatures(client: PoolClient, scenario: Scenario) {
    const {
      rows: [result],
    } = await client.query<{ features: ScenarioFeature[] }>(
      `SELECT COALESCE(
      jsonb_agg(jsonb_build_object('type', 'Feature', 'id', f.id,
        'geometry', ST_AsGeoJSON(COALESCE(m.geom, f.geom), 15, 0)::jsonb,
        'properties', f.properties) ORDER BY f.ordinal), '[]'::jsonb) AS features
      FROM features f LEFT JOIN scenario_moves m ON m.feature_id = f.id AND m.scenario_id = $2
      WHERE f.dataset_id = $1`,
      [scenario.base_dataset_id, scenario.id],
    );
    return { type: "FeatureCollection" as const, features: result.features };
  }
}
