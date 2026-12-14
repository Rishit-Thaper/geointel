import { csvCell } from "../csv";

interface ReportFeature {
  id: string;
  ordinal: number;
  properties: Record<string, unknown>;
}

export interface ReportMatch {
  source: ReportFeature;
  reference: ReportFeature;
  distance_m: number | null;
  site_code: string | null;
}

function nameOf(feature: ReportFeature) {
  const fields = new Map(
    Object.entries(feature.properties)
      .filter(([, value]) => typeof value === "string" && value.trim())
      .map(([key, value]) => [
        key.toLowerCase().replace(/[^a-z]/g, ""),
        String(value).trim(),
      ]),
  );
  return (
    fields.get("name") ??
    fields.get("sitename") ??
    fields.get("label") ??
    fields.get("title") ??
    `Feature ${feature.ordinal}`
  );
}

export function reportCsv(
  sourceName: string,
  targetName: string,
  operation: string,
  threshold: number | null,
  matches: ReportMatch[],
) {
  const header =
    "source_dataset,site_name,site_code,reference_dataset,reference_name,reference_id,operation,threshold_m,distance_m";
  const rows = matches.map(({ source, reference, distance_m, site_code }) =>
    [
      sourceName,
      nameOf(source),
      site_code ?? `ROW-${String(source.ordinal).padStart(4, "0")}`,
      targetName,
      nameOf(reference),
      reference.id,
      operation,
      threshold,
      distance_m,
    ]
      .map(csvCell)
      .join(","),
  );
  return [header, ...rows, ""].join("\r\n");
}
