import { BadRequestException } from "@nestjs/common";
import { parse } from "csv-parse/sync";

export const maxUploadBytes = 1024 * 1024;
const maxFeatures = 5000;

export type DatasetFormat = "csv" | "geojson";
type Position = [number, number];
type Geometry =
  | { type: "Point"; coordinates: Position }
  | { type: "Polygon"; coordinates: Position[][] }
  | { type: "MultiPolygon"; coordinates: Position[][][] };

interface ParsedFeature {
  geometry: Geometry;
  properties: Record<string, unknown>;
}

function fail(message: string): never {
  throw new BadRequestException(message);
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function position(value: unknown, where: string): Position {
  if (!Array.isArray(value) || value.length !== 2) {
    return fail(
      `${where}: expected a two-dimensional [longitude, latitude] position`,
    );
  }
  const [longitude, latitude] = value;
  if (
    typeof longitude !== "number" ||
    typeof latitude !== "number" ||
    !Number.isFinite(longitude) ||
    !Number.isFinite(latitude) ||
    Math.abs(longitude) > 180 ||
    Math.abs(latitude) > 90
  ) {
    return fail(
      `${where}: longitude must be −180 to 180 and latitude −90 to 90`,
    );
  }
  return [longitude, latitude];
}

function polygon(value: unknown, where: string): Position[][] {
  if (!Array.isArray(value) || value.length === 0)
    return fail(`${where}: polygon has no rings`);
  return value.map((ring: unknown) => {
    if (!Array.isArray(ring) || ring.length < 4)
      return fail(`${where}: a polygon ring needs at least four positions`);
    const points = ring.map((point: unknown) => position(point, where));
    const [first] = points;
    const last = points[points.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1])
      return fail(`${where}: polygon rings must be closed`);
    return points;
  });
}

function geometry(value: unknown, where: string): Geometry {
  if (!object(value) || "crs" in value)
    return fail(`${where}: expected a geometry in WGS 84`);
  switch (value.type) {
    case "Point":
      return { type: "Point", coordinates: position(value.coordinates, where) };
    case "Polygon":
      return {
        type: "Polygon",
        coordinates: polygon(value.coordinates, where),
      };
    case "MultiPolygon":
      if (!Array.isArray(value.coordinates) || !value.coordinates.length)
        return fail(`${where}: multipolygon is empty`);
      return {
        type: "MultiPolygon",
        coordinates: value.coordinates.map((item: unknown) =>
          polygon(item, where),
        ),
      };
    default:
      return fail(
        `${where}: supported geometries are Point, Polygon and MultiPolygon`,
      );
  }
}

function parseGeoJson(text: string): ParsedFeature[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return fail("GeoJSON is not valid JSON");
  }
  if (
    !object(data) ||
    "crs" in data ||
    data.type !== "FeatureCollection" ||
    !Array.isArray(data.features)
  ) {
    return fail("GeoJSON must be a WGS 84 FeatureCollection");
  }
  checkCount(data.features.length);
  return data.features.map((item: unknown, index: number) => {
    const where = `GeoJSON feature ${index + 1}`;
    if (!object(item) || item.type !== "Feature" || "crs" in item)
      return fail(`${where}: expected a GeoJSON Feature`);
    if (item.properties !== null && !object(item.properties))
      return fail(`${where}: properties must be an object or null`);
    return {
      geometry: geometry(item.geometry, where),
      properties: item.properties ?? {},
    };
  });
}

function checkCount(count: number) {
  if (count < 1 || count > maxFeatures)
    fail(`Upload must contain 1 to ${maxFeatures} features`);
}

function decimal(value: string) {
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)
    ? Number(value)
    : NaN;
}

function parseCsv(text: string): ParsedFeature[] {
  let records: string[][];
  try {
    records = parse(text, {
      bom: true,
      skip_empty_lines: true,
      to: maxFeatures + 2,
    });
  } catch (error) {
    const line =
      object(error) && typeof error.lines === "number"
        ? ` near line ${error.lines}`
        : "";
    return fail(`Invalid CSV${line}. Check quoting and column counts.`);
  }
  const [header = [], ...rows] = records;
  const columns = header.map((cell) => cell.trim());
  const normalized = columns.map((column) => column.toLowerCase());
  const lon = normalized.indexOf("longitude");
  const lat = normalized.indexOf("latitude");
  if (
    lon < 0 ||
    lat < 0 ||
    columns.some((name) => !name) ||
    new Set(normalized).size !== columns.length
  ) {
    return fail(
      "CSV needs unique, nonempty headers including longitude and latitude",
    );
  }
  checkCount(rows.length);
  return rows.map((row, index) => ({
    geometry: {
      type: "Point",
      coordinates: position(
        [decimal(row[lon].trim()), decimal(row[lat].trim())],
        `CSV record ${index + 2}`,
      ),
    },
    properties: Object.fromEntries(
      columns.flatMap((key, i) =>
        i === lon || i === lat ? [] : [[key, row[i]]],
      ),
    ),
  }));
}

export function parseDataset(
  file: Buffer,
  format: DatasetFormat,
): ParsedFeature[] {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(file);
  } catch {
    return fail("Upload must be UTF-8 text");
  }
  return format === "csv" ? parseCsv(text) : parseGeoJson(text);
}
