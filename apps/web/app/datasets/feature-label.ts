import type { GeoJsonProperties } from "geojson";

const nameFields = ["name", "sitename", "label", "title"];

export function featureLabel(properties: GeoJsonProperties, index: number) {
  const entries = Object.entries(properties ?? {});
  for (const field of nameFields) {
    const found = entries.find(
      ([key, value]) =>
        key.toLowerCase().replace(/[^a-z]/g, "") === field &&
        typeof value === "string" &&
        value.trim(),
    );
    if (found) return { key: found[0], text: String(found[1]).trim() };
  }
  return { key: null, text: `Feature ${index + 1}` };
}
