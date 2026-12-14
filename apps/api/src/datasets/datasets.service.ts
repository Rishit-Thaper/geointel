import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { DatabaseService } from "../database.service";
import { EnterprisesService } from "../enterprises/enterprises.service";
import { type DatasetFormat, parseDataset } from "./parse-dataset";
import type { ReferenceLayerMetadata } from "./reference-layer";

export interface Dataset {
  id: string;
  name: string;
  format: DatasetFormat;
  feature_count: number;
  reference_category: ReferenceLayerMetadata["category"] | null;
  data_source: string | null;
  data_updated_on: string | null;
}

const datasetFields =
  "id, name, format, feature_count, reference_category, data_source, to_char(data_updated_on, 'YYYY-MM-DD') AS data_updated_on";

@Injectable()
export class DatasetsService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(EnterprisesService)
    private readonly enterprises: EnterprisesService,
  ) {}

  list(accountId: string, enterpriseId: string) {
    return this.db.transaction(async (client) => {
      await this.enterprises.requireRole(client, accountId, enterpriseId);
      return (
        await client.query<Dataset>(
          `SELECT ${datasetFields} FROM datasets WHERE enterprise_id = $1 ORDER BY created_at DESC, id`,
          [enterpriseId],
        )
      ).rows;
    });
  }

  updateReference(
    accountId: string,
    enterpriseId: string,
    datasetId: string,
    reference: ReferenceLayerMetadata,
  ) {
    return this.db.transaction(async (client) => {
      await this.enterprises.requireRole(client, accountId, enterpriseId);
      const {
        rows: [dataset],
      } = await client.query<Dataset>(
        `UPDATE datasets SET reference_category = $3, data_source = $4, data_updated_on = $5
         WHERE enterprise_id = $1 AND id = $2 RETURNING ${datasetFields}`,
        [
          enterpriseId,
          datasetId,
          reference.category,
          reference.source,
          reference.updatedOn,
        ],
      );
      if (!dataset) throw new NotFoundException("Dataset not found");
      return dataset;
    });
  }

  upload(
    accountId: string,
    enterpriseId: string,
    name: string,
    format: DatasetFormat,
    file: Buffer,
    reference?: ReferenceLayerMetadata,
  ) {
    return this.db.transaction(async (client) => {
      await this.enterprises.requireRole(client, accountId, enterpriseId);
      const features = parseDataset(file, format);
      const {
        rows: [dataset],
      } = await client.query<Dataset>(
        `INSERT INTO datasets (enterprise_id, name, format, feature_count, reference_category, data_source, data_updated_on)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${datasetFields}`,
        [
          enterpriseId,
          name,
          format,
          features.length,
          reference?.category,
          reference?.source,
          reference?.updatedOn,
        ],
      );
      try {
        await client.query(
          `INSERT INTO features (dataset_id, ordinal, geom, properties)
          SELECT $1, ordinal, ST_SetSRID(ST_GeomFromGeoJSON(feature->'geometry'), 4326), feature->'properties'
          FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS input(feature, ordinal)`,
          [dataset.id, JSON.stringify(features)],
        );
      } catch (error) {
        if (error && typeof error === "object") {
          if (
            "constraint" in error &&
            error.constraint === "features_valid_geometry"
          ) {
            throw new BadRequestException(
              "Upload contains an invalid geometry. Check polygon boundaries for self-intersections and invalid holes.",
            );
          }
          if (
            "code" in error &&
            ["22P05", "22003", "54001"].includes(String(error.code))
          ) {
            throw new BadRequestException(
              "Upload contains unsupported property values",
            );
          }
        }
        throw error;
      }
      return dataset;
    });
  }

  features(accountId: string, enterpriseId: string, datasetId: string) {
    return this.db.transaction(async (client) => {
      await this.enterprises.requireRole(client, accountId, enterpriseId);
      const {
        rows: [dataset],
      } = await client.query<{ features: unknown[] }>(
        `SELECT COALESCE(
        jsonb_agg(jsonb_build_object('type', 'Feature', 'id', f.id,
          'geometry', ST_AsGeoJSON(f.geom, 15, 0)::jsonb, 'properties', f.properties)
          ORDER BY f.ordinal) FILTER (WHERE f.id IS NOT NULL), '[]'::jsonb) AS features
        FROM datasets d LEFT JOIN features f ON f.dataset_id = d.id
        WHERE d.enterprise_id = $1 AND d.id = $2 GROUP BY d.id`,
        [enterpriseId, datasetId],
      );
      if (!dataset) throw new NotFoundException("Dataset not found");
      return { type: "FeatureCollection" as const, features: dataset.features };
    });
  }
}
