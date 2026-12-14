import { BadRequestException } from "@nestjs/common";
import { csvCell } from "../csv";

export interface ScenarioFeature {
  type: "Feature";
  id: string;
  geometry: { type: string; coordinates: unknown };
  properties: Record<string, unknown>;
}

export function pointCsv(features: ScenarioFeature[]) {
  if (features.some((feature) => feature.geometry.type !== "Point")) {
    throw new BadRequestException("Use GeoJSON to export a dataset with areas");
  }
  const keys = [
    ...new Set(features.flatMap((feature) => Object.keys(feature.properties))),
  ].sort();
  const headers = new Set(["longitude", "latitude"]);
  const columns = keys.map((key) => {
    let header = key;
    while (headers.has(header.toLowerCase())) header = `property_${header}`;
    headers.add(header.toLowerCase());
    return header;
  });
  const rows = [["longitude", "latitude", ...columns].map(csvCell).join(",")];
  for (const feature of features) {
    const [longitude, latitude] = feature.geometry.coordinates as [
      number,
      number,
    ];
    rows.push(
      [
        longitude,
        latitude,
        ...keys.map((key) =>
          Object.hasOwn(feature.properties, key)
            ? feature.properties[key]
            : null,
        ),
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `${rows.join("\r\n")}\r\n`;
}
