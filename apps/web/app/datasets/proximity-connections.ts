import type { FeatureCollection, LineString } from "geojson";
import type { DatasetFeatures, MapLayer } from "./dataset-map";
import type { AnalysisResult } from "./spatial-analysis";

export function proximityConnections(
  layers: MapLayer[],
  result: AnalysisResult | null,
) {
  const paths: FeatureCollection<LineString> = {
    type: "FeatureCollection",
    features: [],
  };
  const references = new Set<DatasetFeatures["features"][number]>();
  if (result?.operation !== "proximity") return { paths, references };

  const source = layers.find((layer) => layer.id === result.sourceDatasetId);
  const target = layers.find((layer) => layer.id === result.targetDatasetId);
  if (!source || !target) return { paths, references };

  const sourceById = new Map(
    source.data.features.map((feature) => [feature.id, feature]),
  );
  const targetById = new Map(
    target.data.features.map((feature) => [feature.id, feature]),
  );
  for (const match of result.matches) {
    const from = sourceById.get(match.sourceFeatureId);
    if (from?.geometry.type !== "Point") continue;
    const start = from.geometry.coordinates;
    for (const id of match.referenceFeatureIds) {
      const to = targetById.get(id);
      if (to?.geometry.type !== "Point") continue;
      const end = to.geometry.coordinates;
      if (start[0] === end[0] && start[1] === end[1]) continue;
      paths.features.push({
        type: "Feature",
        geometry: { type: "LineString", coordinates: [start, end] },
        properties: {},
      });
      references.add(to);
    }
  }
  return { paths, references };
}
