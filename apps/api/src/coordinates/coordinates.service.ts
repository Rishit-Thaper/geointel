import { createHash } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { PoolClient } from "pg";
import { DatabaseService } from "../database.service";
import { EnterprisesService } from "../enterprises/enterprises.service";
import type { siteInput } from "./site-input";

type SiteInput = ReturnType<typeof siteInput>;
interface SiteRow {
  id: string;
  site_code: string;
  name: string;
  description: string;
  industry: string;
  geometry: { type: "Point" | "LineString" | "Polygon"; coordinates: unknown };
  revision: number;
}

const siteFields =
  "id, site_code, name, description, industry, revision, ST_AsGeoJSON(geom, 15, 0)::jsonb AS geometry";

function presentSite(row: SiteRow) {
  const { geometry, ...site } = row;
  const shape =
    geometry.type === "Point"
      ? "point"
      : geometry.type === "LineString"
        ? "line"
        : "area";
  const vertices =
    geometry.type === "Point"
      ? [geometry.coordinates]
      : geometry.type === "Polygon"
        ? (geometry.coordinates as unknown[][])[0].slice(0, -1)
        : geometry.coordinates;
  return { ...site, shape, vertices };
}

@Injectable()
export class CoordinatesService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(EnterprisesService)
    private readonly enterprises: EnterprisesService,
  ) {}

  list(account: string, enterprise: string) {
    return this.db.transaction(async (client) => {
      await this.enterprises.requireRole(client, account, enterprise);
      return this.listSites(client, enterprise);
    });
  }

  save(account: string, enterprise: string, site: SiteInput) {
    return this.db.transaction(async (client) => {
      await this.enterprises.requireRole(client, account, enterprise);
      const row = await this.writeSite(client, enterprise, site);
      if (!row) {
        const {
          rows: [current],
        } = await client.query<SiteRow>(
          `SELECT ${siteFields} FROM coordinate_sites WHERE enterprise_id = $1 AND id = $2`,
          [enterprise, site.id],
        );
        if (
          current &&
          current.name === site.name &&
          current.description === site.description &&
          current.industry === site.industry &&
          JSON.stringify(current.geometry.coordinates) ===
            JSON.stringify(site.geometry.coordinates) &&
          current.geometry.type === site.geometry.type
        )
          return presentSite(current);
        throw new ConflictException(
          "This site changed in another session. Reopen it before saving.",
        );
      }
      return presentSite(row);
    });
  }

  import(account: string, enterprise: string, sites: SiteInput[]) {
    return this.db.transaction(async (client) => {
      await this.enterprises.requireRole(client, account, enterprise);
      for (const site of [...sites].sort((a, b) => a.id.localeCompare(b.id)))
        await this.writeSite(client, enterprise, {
          ...site,
          revision: undefined,
        });
      return this.listSites(client, enterprise);
    });
  }

  snapshot(account: string, enterprise: string, ids: string[]) {
    return this.db.transaction(async (client) => {
      await this.enterprises.requireRole(client, account, enterprise);
      const { rows } = await client.query<SiteRow>(
        `SELECT ${siteFields} FROM coordinate_sites
         WHERE enterprise_id = $1 AND id = ANY($2::uuid[]) ORDER BY created_at, id`,
        [enterprise, ids],
      );
      if (rows.length !== ids.length)
        throw new NotFoundException("A selected site is unavailable");
      const snapshotId = createHash("sha256")
        .update(
          JSON.stringify([
            "coordinate-snapshot",
            enterprise,
            rows.map(({ id, revision }) => [id, revision]),
          ]),
        )
        .digest("hex")
        .slice(0, 32);
      const name =
        rows.length === 1
          ? `${rows[0].name} (site snapshot)`
          : `Site snapshot · ${rows.length} sites`;
      const {
        rows: [dataset],
      } = await client.query<{ id: string }>(
        `INSERT INTO datasets (id, enterprise_id, name, format, feature_count)
         VALUES ($1, $2, $3, 'geojson', $4) ON CONFLICT (id) DO NOTHING RETURNING id`,
        [snapshotId, enterprise, name, rows.length],
      );
      if (!dataset) {
        const {
          rows: [existing],
        } = await client.query<{ id: string }>(
          "SELECT id FROM datasets WHERE id = $1 AND enterprise_id = $2",
          [snapshotId, enterprise],
        );
        if (!existing)
          throw new ConflictException("Unable to prepare the site snapshot");
        return existing;
      }
      const features = rows.map(
        ({ id, site_code, name, industry, description, geometry }) => ({
          geometry,
          properties: { site_id: id, site_code, name, industry, description },
        }),
      );
      await client.query(
        `INSERT INTO features (dataset_id, ordinal, geom, properties)
         SELECT $1, ordinal, ST_SetSRID(ST_GeomFromGeoJSON(feature->'geometry'), 4326), feature->'properties'
         FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS input(feature, ordinal)`,
        [dataset.id, JSON.stringify(features)],
      );
      return dataset;
    });
  }

  private async listSites(client: PoolClient, enterprise: string) {
    const { rows } = await client.query<SiteRow>(
      `SELECT ${siteFields} FROM coordinate_sites WHERE enterprise_id = $1 ORDER BY created_at, id`,
      [enterprise],
    );
    return rows.map(presentSite);
  }

  private async writeSite(
    client: PoolClient,
    enterprise: string,
    site: SiteInput,
  ) {
    const params = [
      enterprise,
      site.id,
      site.name,
      site.description,
      site.industry,
      JSON.stringify(site.geometry),
    ];
    if (params.some((value) => value.includes("\0")))
      throw new BadRequestException(
        "Site details contain unsupported characters",
      );
    const geometry = "ST_SetSRID(ST_GeomFromGeoJSON($6::jsonb), 4326)";
    try {
      const {
        rows: [row],
      } = await client.query<SiteRow>(
        site.revision === undefined
          ? `INSERT INTO coordinate_sites (enterprise_id, id, name, description, industry, geom)
             VALUES ($1, $2, $3, $4, $5, ${geometry}) ON CONFLICT DO NOTHING RETURNING ${siteFields}`
          : `UPDATE coordinate_sites SET name = $3, description = $4, industry = $5, geom = ${geometry}, revision = revision + 1
             WHERE enterprise_id = $1 AND id = $2 AND revision = $7 RETURNING ${siteFields}`,
        site.revision === undefined ? params : [...params, site.revision],
      );
      return row;
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        ["23514", "22P05"].includes(String(error.code))
      )
        throw new BadRequestException("Invalid site details or geometry");
      throw error;
    }
  }
}
