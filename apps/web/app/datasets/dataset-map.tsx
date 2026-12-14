"use client";

import type {
  FeatureCollection,
  GeoJsonProperties,
  LineString,
  MultiPolygon,
  Point,
  Polygon,
} from "geojson";
import {
  Map as LibreMap,
  LngLatBounds,
  type MapMouseEvent,
  Marker,
  NavigationControl,
  Popup,
  type RasterTileSource,
  setWorkerUrl,
} from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import { featureLabel } from "./feature-label";
import { proximityConnections } from "./proximity-connections";
import type { AnalysisResult } from "./spatial-analysis";

export type DatasetFeatures = FeatureCollection<
  Point | LineString | Polygon | MultiPolygon
>;
export interface MapLayer {
  id: string;
  name: string;
  data: DatasetFeatures;
}

export interface PointEditor {
  position: [number, number];
  onMove: (position: [number, number]) => void;
  label?: string;
}

export interface MapHandle {
  position: [number, number];
  label: string;
  kind: "vertex" | "edge" | "site";
  number?: number;
  onClick?: () => void;
  onMove?: PointEditor["onMove"];
}

const palette = ["#00d5b0", "#ffc657", "#7fb0ff", "#ff85aa", "#bd9bff"];
const satelliteApiKey = process.env.NEXT_PUBLIC_ARCGIS_API_KEY?.trim();
type Basemap = "streets" | "satellite" | "none";

function fit(map: LibreMap, data: DatasetFeatures) {
  const bounds = new LngLatBounds();
  for (const feature of data.features) {
    const geo = feature.geometry;
    const positions =
      geo.type === "Point"
        ? [geo.coordinates]
        : geo.type === "LineString"
          ? geo.coordinates
          : geo.type === "Polygon"
            ? geo.coordinates.flat()
            : geo.coordinates.flat(2);
    for (const [lon, lat] of positions) bounds.extend([lon, lat]);
  }
  if (!bounds.isEmpty())
    map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 0 });
}

export function DatasetMap({
  layers,
  focus,
  result,
  satelliteEnabled = false,
  pointEditor,
  handles,
  onCoordinateClick,
  onCoordinateDoubleClick,
}: {
  layers: MapLayer[];
  focus: MapLayer | null;
  result: AnalysisResult | null;
  satelliteEnabled?: boolean;
  pointEditor?: PointEditor;
  handles?: MapHandle[];
  onCoordinateClick?: (position: [number, number], featureId?: string) => void;
  onCoordinateDoubleClick?: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<LibreMap | null>(null);
  const [error, setError] = useState("");
  const [basemap, setBasemap] = useState<Basemap>("streets");
  const [satelliteFailed, setSatelliteFailed] = useState(false);
  const imageryKey = satelliteEnabled ? satelliteApiKey : undefined;
  const connections = useMemo(
    () => proximityConnections(layers, result),
    [layers, result],
  );
  const [selected, setSelected] = useState<{
    dataset: string;
    type: string;
    properties: GeoJsonProperties;
  } | null>(null);

  useEffect(() => {
    if (!container.current) return;
    setWorkerUrl(
      new URL(
        "maplibre-gl/dist/maplibre-gl-worker.mjs",
        import.meta.url,
      ).toString(),
    );
    let instance: LibreMap;
    try {
      instance = new LibreMap({
        container: container.current,
        renderWorldCopies: false,
        center: [0, 0],
        zoom: 1,
        style: {
          version: 8,
          sources: {
            streets: {
              type: "raster",
              tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
              tileSize: 256,
              maxzoom: 19,
              attribution:
                '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
            },
          },
          layers: [
            {
              id: "ground",
              type: "background",
              paint: { "background-color": "#21333c" },
            },
            { id: "streets", type: "raster", source: "streets" },
          ],
        },
      });
    } catch {
      setError(
        "MapLibre could not start. Check that WebGL is enabled in your browser.",
      );
      return;
    }
    instance.addControl(new NavigationControl({ showCompass: false }));
    instance.getCanvas().setAttribute("aria-label", "Enterprise dataset map");
    instance.once("load", () => setMap(instance));
    return () => instance.remove();
  }, []);

  useEffect(() => {
    map?.setLayoutProperty(
      "streets",
      "visibility",
      basemap === "streets" ? "visible" : "none",
    );
  }, [map, basemap]);

  useEffect(() => {
    if (!map || basemap !== "satellite" || !imageryKey) return;
    const id = "satellite";
    map.addSource(id, {
      type: "raster",
      tiles: [
        `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=${encodeURIComponent(imageryKey)}`,
      ],
      tileSize: 256,
      maxzoom: 19,
      attribution:
        '<a href="https://www.esri.com/">Powered by Esri</a> | Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    });
    const source = map.getSource<RasterTileSource>(id);
    const onError = () => {
      setSatelliteFailed(true);
      setBasemap("streets");
    };
    source?.on("error", onError);
    // Insert below the drawing layers to preserve map position and interactions.
    map.addLayer({ id, type: "raster", source: id }, "streets");

    return () => {
      source?.off("error", onError);
      if (map.getLayer(id)) map.removeLayer(id);
      if (map.getSource(id)) map.removeSource(id);
    };
  }, [map, basemap, imageryKey]);

  useEffect(() => {
    if (!map) return;
    const overlayIds: string[] = [];
    const source = layers.find((layer) => layer.id === result?.sourceDatasetId);
    const matchedIds = new Set(result?.matchedFeatureIds);
    const indices =
      source?.data.features.flatMap((feature, index) =>
        typeof feature.id === "string" && matchedIds.has(feature.id)
          ? [index]
          : [],
      ) ?? [];
    for (const [index, layer] of layers.entries()) {
      const color = palette[index % palette.length];
      map.addSource(layer.id, {
        type: "geojson",
        data: layer.data,
        generateId: true,
      });
      map.addLayer({
        id: `${layer.id}-areas`,
        source: layer.id,
        type: "fill",
        filter: ["==", ["geometry-type"], "Polygon"],
        paint: {
          "fill-color": color,
          "fill-opacity": 0.32,
          "fill-outline-color": color,
        },
      });
      overlayIds.push(`${layer.id}-areas`);
      if (
        layer.data.features.some(
          (feature) => feature.geometry.type === "LineString",
        )
      ) {
        const lineId = `${layer.id}-lines`;
        map.addLayer({
          id: lineId,
          source: layer.id,
          type: "line",
          filter: ["==", ["geometry-type"], "LineString"],
          paint: { "line-color": color, "line-width": 3 },
        });
        overlayIds.push(lineId);
      }
    }
    if (source && indices.length) {
      map.addLayer({
        id: "analysis-areas",
        source: source.id,
        type: "fill",
        filter: [
          "all",
          ["==", ["geometry-type"], "Polygon"],
          ["in", ["id"], ["literal", indices]],
        ],
        paint: {
          "fill-color": "#fff27a",
          "fill-opacity": 0.65,
          "fill-outline-color": "#fff27a",
        },
      });
      overlayIds.push("analysis-areas");
    }
    const hasConnections = connections.paths.features.length > 0;
    if (hasConnections) {
      map.addSource("analysis-connections", {
        type: "geojson",
        data: connections.paths,
      });
      map.addLayer({
        id: "analysis-connections-outline",
        source: "analysis-connections",
        type: "line",
        layout: { "line-cap": "round" },
        paint: { "line-color": "#15242b", "line-width": 5 },
      });
      map.addLayer({
        id: "analysis-connections",
        source: "analysis-connections",
        type: "line",
        paint: {
          "line-color": "#58d7ff",
          "line-width": 3,
          "line-dasharray": [2, 1],
        },
      });
    }
    // Draw points above every polygon, including polygons from later uploads.
    for (const [index, layer] of layers.entries()) {
      const id = `${layer.id}-points`;
      map.addLayer({
        id,
        source: layer.id,
        type: "circle",
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-radius": 7,
          "circle-color": palette[index % palette.length],
          "circle-stroke-width": 2,
          "circle-stroke-color": "#15242b",
        },
      });
      overlayIds.push(id);
    }
    if (source && indices.length) {
      map.addLayer({
        id: "analysis-points",
        source: source.id,
        type: "circle",
        filter: [
          "all",
          ["==", ["geometry-type"], "Point"],
          ["in", ["id"], ["literal", indices]],
        ],
        paint: {
          "circle-radius": 9,
          "circle-color": "#fff27a",
          "circle-stroke-width": 2,
          "circle-stroke-color": "#15242b",
        },
      });
      overlayIds.push("analysis-points");
    }

    const atPoint = (point: { x: number; y: number }) => {
      const [hit] = overlayIds.length
        ? map.queryRenderedFeatures([point.x, point.y], { layers: overlayIds })
        : [];
      const layer = layers.find((entry) => entry.id === hit?.source);
      // MapLibre uses the feature index as its render ID. Read the original
      // feature so nested properties are kept intact.
      const feature =
        typeof hit?.id === "number" ? layer?.data.features[hit.id] : undefined;
      return layer && feature && typeof hit?.id === "number"
        ? { layer, feature, index: hit.id }
        : null;
    };

    const inspect = (event: MapMouseEvent) => {
      const match = atPoint(event.point);
      if (onCoordinateClick) {
        if (onCoordinateDoubleClick && event.originalEvent.detail > 1) return;
        const { lng, lat } = event.lngLat.wrap();
        const id =
          typeof match?.feature.id === "string" ? match.feature.id : undefined;
        onCoordinateClick([lng, lat], id);
        return;
      }
      setSelected(
        match
          ? {
              dataset: match.layer.name,
              type: match.feature.geometry.type,
              properties: match.feature.properties,
            }
          : null,
      );
    };
    const canvas = map.getCanvas();
    const popup = new Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
      className: "site-tooltip",
    });
    let hovered: DatasetFeatures["features"][number] | undefined;
    const clearHover = () => {
      hovered = undefined;
      canvas.style.cursor = "";
      popup.remove();
    };
    const hover = (event: MapMouseEvent) => {
      const match = atPoint(event.point);
      if (!match) {
        clearHover();
        return;
      }
      const { layer, feature, index } = match;
      if (hovered !== feature) {
        hovered = feature;
        const label = featureLabel(feature.properties, index);
        const details = document.createElement("div");
        details.setAttribute("role", "tooltip");
        const title = document.createElement("strong");
        title.textContent = label.text;
        details.append(title);
        const dataset = document.createElement("div");
        dataset.textContent = layer.name;
        details.append(dataset);
        const entries = Object.entries(feature.properties ?? {}).filter(
          ([key, value]) =>
            key !== label.key &&
            ["string", "number", "boolean"].includes(typeof value),
        );
        for (const [key, value] of entries.slice(0, 3)) {
          const property = document.createElement("div");
          property.textContent = `${key}: ${value}`;
          details.append(property);
        }
        popup.setDOMContent(details);
        canvas.style.cursor = "pointer";
      }
      popup.setLngLat(event.lngLat);
      if (!popup.isOpen()) popup.addTo(map);
    };
    setSelected(null);
    map.on("click", inspect);
    map.on("mousemove", hover);
    canvas.addEventListener("mouseleave", clearHover);
    return () => {
      map.off("click", inspect);
      map.off("mousemove", hover);
      canvas.removeEventListener("mouseleave", clearHover);
      clearHover();
      for (const id of overlayIds) if (map.getLayer(id)) map.removeLayer(id);
      if (hasConnections && map.getSource("analysis-connections")) {
        map.removeLayer("analysis-connections");
        map.removeLayer("analysis-connections-outline");
        map.removeSource("analysis-connections");
      }
      for (const layer of layers)
        if (map.getSource(layer.id)) map.removeSource(layer.id);
    };
  }, [
    map,
    layers,
    result,
    connections,
    onCoordinateClick,
    onCoordinateDoubleClick,
  ]);

  useEffect(() => {
    if (!map || !onCoordinateDoubleClick) return;
    const finish = (event: MapMouseEvent) => {
      event.preventDefault();
      onCoordinateDoubleClick();
    };
    map.on("dblclick", finish);
    map.doubleClickZoom.disable();
    return () => {
      map.off("dblclick", finish);
      map.doubleClickZoom.enable();
    };
  }, [map, onCoordinateDoubleClick]);

  useEffect(() => {
    if (!map || !handles?.length) return;
    const markers = handles.map(
      ({ position, label, kind, number, onClick, onMove }) => {
        const button = document.createElement("button");
        button.type = "button";
        button.disabled = !onClick && !onMove;
        button.className = `map-handle map-handle-${kind}`;
        button.setAttribute("aria-label", label);
        button.title = label;
        if (number !== undefined) button.textContent = String(number);
        button.onclick = (event) => {
          event.stopPropagation();
          onClick?.();
        };
        const marker = new Marker({
          element: button,
          draggable: Boolean(onMove),
        })
          .setLngLat(position)
          .addTo(map);
        if (onMove)
          marker.on("dragend", () => {
            const { lng, lat } = marker.getLngLat().wrap();
            marker.setLngLat(position);
            onMove([lng, lat]);
          });
        return marker;
      },
    );
    return () => {
      for (const marker of markers) marker.remove();
    };
  }, [map, handles]);

  useEffect(() => {
    if (map && focus) fit(map, focus.data);
  }, [map, focus]);

  useEffect(() => {
    if (!map || !pointEditor) return;
    const marker = new Marker({ color: "#58d7ff", draggable: true })
      .setLngLat(pointEditor.position)
      .addTo(map);
    marker
      .getElement()
      .setAttribute(
        "aria-label",
        pointEditor.label ?? "Proposed point, drag to move",
      );
    marker.on("dragend", () => {
      const { lng, lat } = marker.getLngLat().wrap();
      pointEditor.onMove([lng, lat]);
    });
    return () => {
      marker.remove();
    };
  }, [map, pointEditor]);

  return (
    <>
      {!satelliteEnabled && (
        <label className="toggle">
          <input
            type="checkbox"
            checked={basemap === "streets"}
            onChange={(event) =>
              setBasemap(event.target.checked ? "streets" : "none")
            }
          />
          Street basemap
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      {connections.paths.features.length > 0 && (
        <p className="connection-legend">
          <span aria-hidden="true" />
          Dashed lines connect matching point markers.
        </p>
      )}
      <div className="dataset-map-frame">
        <div ref={container} className="dataset-map" />
        {satelliteEnabled && (
          <fieldset className="map-basemap" aria-label="Basemap">
            {(["streets", "satellite", "none"] as const).map((view) => (
              <button
                key={view}
                type="button"
                aria-pressed={basemap === view}
                disabled={view === "satellite" && !imageryKey}
                title={
                  view === "satellite" && !imageryKey
                    ? "Satellite requires an ArcGIS API key"
                    : undefined
                }
                onClick={() => {
                  setSatelliteFailed(false);
                  setBasemap(view);
                }}
              >
                {
                  { streets: "Street", satellite: "Satellite", none: "None" }[
                    view
                  ]
                }
              </button>
            ))}
          </fieldset>
        )}
      </div>
      {satelliteEnabled && (!imageryKey || satelliteFailed) && (
        <p
          className="map-basemap-note"
          role={satelliteFailed ? "status" : undefined}
        >
          {satelliteFailed
            ? "Satellite imagery could not load. Street view is active."
            : "Satellite requires an ArcGIS API key."}
        </p>
      )}
      {selected && (
        <section className="feature-details" aria-label="Selected feature">
          <h3>{selected.dataset}</h3>
          <p>{selected.type}</p>
          {Object.keys(selected.properties ?? {}).length ? (
            <dl>
              {Object.entries(selected.properties ?? {}).map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>
                    {typeof value === "string" ? value : JSON.stringify(value)}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p>No feature properties.</p>
          )}
        </section>
      )}
    </>
  );
}
