"use client";

import { useParams, useRouter } from "next/navigation";
import { type FormEvent, useEffect, useId, useMemo, useState } from "react";
import { ApiError, api, post } from "../../../account-api";
import {
  type DatasetFeatures,
  DatasetMap,
  type MapHandle,
  type MapLayer,
} from "../../../datasets/dataset-map";
import { downloadFile } from "../../../download-file";
import { useWorkspace } from "../../../workspace";
import {
  allCoordinatesFile,
  type Coordinate,
  coordinateFile,
  maxVertices,
  polygonAreaSquareMetres,
  type Shape,
  shapeError,
  validCoordinate,
} from "./geometry-export";

const industries = [
  "Agriculture",
  "Construction",
  "Energy",
  "Environment",
  "Infrastructure",
  "Mining",
  "Real estate",
  "Telecommunications",
  "Other",
];
const geometryLabels: Record<Shape, string> = {
  point: "Asset",
  line: "Linear",
  area: "Area",
};
const areaNumber = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

function formatArea(squareMetres: number) {
  if (squareMetres >= 1_000_000)
    return `${areaNumber.format(squareMetres / 1_000_000)} km²`;
  if (squareMetres >= 10_000)
    return `${areaNumber.format(squareMetres / 10_000)} ha`;
  if (squareMetres < 0.01) return "<0.01 m²";
  return `${areaNumber.format(squareMetres)} m²`;
}

interface Vertex {
  id: string;
  position: Coordinate;
}

interface SavedLocation {
  id: string;
  site_code?: string;
  name: string;
  description?: string;
  industry: string;
  shape: Shape;
  vertices: Vertex[];
  revision?: number;
}

type SharedSite = Omit<SavedLocation, "vertices"> & { vertices: Coordinate[] };

function sharedLocation(site: SharedSite): SavedLocation {
  return {
    ...site,
    vertices: site.vertices.map((position, index) => ({
      id: `${site.id}:${index}`,
      position,
    })),
  };
}

function sitePayload({
  vertices,
  description,
  ...site
}: SavedLocation): SharedSite {
  return {
    ...site,
    description: description ?? "",
    vertices: vertices.map((vertex) => vertex.position),
  };
}

function readLocations(key: string): SavedLocation[] {
  const saved = JSON.parse(localStorage.getItem(key) ?? "[]");
  if (!Array.isArray(saved)) throw new Error("Invalid saved locations");
  return saved;
}

function locationFeature(
  name: string,
  shape: Shape,
  positions: Coordinate[],
  valid: boolean,
): DatasetFeatures["features"][number] | undefined {
  const properties = { name, type: geometryLabels[shape] };
  if (shape === "point" && positions.length)
    return {
      type: "Feature",
      geometry: { type: "Point", coordinates: positions[0] },
      properties,
    };
  if (shape === "area" && valid)
    return {
      type: "Feature",
      geometry: {
        type: "Polygon",
        coordinates: [[...positions, positions[0]]],
      },
      properties,
    };
  if (positions.length >= 2)
    return {
      type: "Feature",
      geometry: { type: "LineString", coordinates: positions },
      properties,
    };
}

function round([longitude, latitude]: Coordinate): Coordinate {
  return [Number(longitude.toFixed(7)), Number(latitude.toFixed(7))];
}

function locationLayer(locations: SavedLocation[]): MapLayer {
  const features = locations.flatMap((location) => {
    const feature = locationFeature(
      location.name,
      location.shape,
      location.vertices.map((vertex) => vertex.position),
      true,
    );
    return feature
      ? [
          {
            ...feature,
            id: location.id,
            properties: {
              ...feature.properties,
              "Site code": location.site_code,
            },
          },
        ]
      : [];
  });
  return {
    id: "saved-locations",
    name: "Saved locations",
    data: { type: "FeatureCollection", features },
  };
}

export default function CoordinateBuilder() {
  const { id } = useParams<{ id: string }>();
  const { account } = useWorkspace();
  if (!account) return null;
  const storageKey = `geointel:coordinates:${account.id}:${id}`;
  return (
    <LocationBuilder
      key={storageKey}
      storageKey={storageKey}
      enterpriseId={id}
    />
  );
}

function LocationBuilder({
  storageKey,
  enterpriseId,
}: {
  storageKey: string;
  enterpriseId: string;
}) {
  const router = useRouter();
  const sitesPath = `/enterprises/${enterpriseId}/coordinate-sites`;
  const [legacySites, setLegacySites] = useState<SavedLocation[]>([]);
  const [selectedSites, setSelectedSites] = useState<string[]>([]);
  const [working, setWorking] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const { registerLeaveGuard } = useWorkspace();
  const industryLabel = useId();
  const geometryLabel = useId();
  const descriptionLabel = useId();
  const [locations, setLocations] = useState<SavedLocation[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [original, setOriginal] = useState<SavedLocation>();
  const [siteId, setSiteId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sessionIndustry, setSessionIndustry] = useState("");
  const [shape, setShape] = useState<Shape>("area");
  const [vertices, setVertices] = useState<Vertex[]>([]);
  const [selected, setSelected] = useState("");
  const [focus, setFocus] = useState<MapLayer | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [moving, setMoving] = useState(false);
  const [insertAfter, setInsertAfter] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    void api<SharedSite[]>(sitesPath, { signal: controller.signal })
      .then((sites) => {
        if (controller.signal.aborted) return;
        const saved = sites.map(sharedLocation);
        setLocations(saved);
        if (saved.length) setFocus(locationLayer(saved));
        let preferred = "";
        try {
          preferred = localStorage.getItem(`${storageKey}:industry`) ?? "";
          setLegacySites(readLocations(storageKey));
        } catch {
          setError("Browser-only sites could not be opened.");
        }
        setSessionIndustry(
          industries.includes(preferred)
            ? preferred
            : (saved.at(-1)?.industry ?? ""),
        );
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : "Could not load saved sites.",
          );
      });
    return () => controller.abort();
  }, [sitesPath, storageKey, loadAttempt]);

  const pendingImport = legacySites.filter(
    (site) => !locations?.some((saved) => saved.id === site.id),
  );
  const industry = original?.industry ?? sessionIndustry;
  const siteName = name.trim() || `Site ${(locations?.length ?? 0) + 1}`;
  const dirty =
    editing &&
    (description !== (original?.description ?? "") ||
      (original
        ? name !== original.name ||
          shape !== original.shape ||
          vertices !== original.vertices
        : name.trim() !== "" || vertices.length > 0));

  useEffect(() => {
    if (!dirty) return;
    const unregister = registerLeaveGuard((leave) => {
      if (window.confirm("Leave without saving this location?")) leave();
    });
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => {
      unregister();
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty, registerLeaveGuard]);

  const current = vertices.find((vertex) => vertex.id === selected);
  const positions = useMemo(
    () => vertices.map((vertex) => vertex.position),
    [vertices],
  );
  const validation = useMemo(
    () => shapeError(shape, positions),
    [shape, positions],
  );
  const area =
    editing && shape === "area" && !validation
      ? formatArea(polygonAreaSquareMetres(positions))
      : null;
  const savedAreas = useMemo(
    () =>
      new Map(
        (locations ?? [])
          .filter((location) => location.shape === "area")
          .map((location) => [
            location.id,
            formatArea(
              polygonAreaSquareMetres(
                location.vertices.map((vertex) => vertex.position),
              ),
            ),
          ]),
      ),
    [locations],
  );
  const draftLayer = useMemo<MapLayer>(() => {
    const features: DatasetFeatures["features"] = vertices.map(
      (vertex, index) => ({
        type: "Feature",
        id: vertex.id,
        geometry: { type: "Point", coordinates: vertex.position },
        properties: {
          name: shape === "point" ? "Asset" : `Vertex ${index + 1}`,
        },
      }),
    );
    const geometry = locationFeature(
      name,
      shape,
      positions,
      !drawing && !validation,
    );
    if (shape !== "point" && geometry) features.unshift(geometry);
    return {
      id: "coordinate-builder",
      name: name.trim() || "Coordinate preview",
      data: { type: "FeatureCollection", features },
    };
  }, [drawing, name, positions, shape, validation, vertices]);

  const layers = useMemo<MapLayer[]>(() => {
    const savedLayer = locationLayer(
      (locations ?? []).filter((location) => location.id !== original?.id),
    );
    return editing ? [savedLayer, draftLayer] : [savedLayer];
  }, [draftLayer, editing, locations, original]);

  function openLocation(location?: SavedLocation, startEditing = true) {
    if (startEditing && !location && !sessionIndustry) return;
    if (dirty && !window.confirm("Discard unsaved changes to this location?"))
      return;
    setOriginal(location);
    setSiteId(location?.id ?? (startEditing ? crypto.randomUUID() : ""));
    setName(location?.name ?? "");
    setDescription(location?.description ?? "");
    setShape(location?.shape ?? (startEditing ? shape : "area"));
    setVertices(location?.vertices ?? []);
    setSelected("");
    setInsertAfter("");
    setMoving(false);
    setError("");
    setStatus("");
    setEditing(startEditing);
    setDrawing(startEditing && !location);
    if (location) setFocus(locationLayer([location]));
  }

  function selectIndustry(next: string) {
    setSessionIndustry(next);
    setError("");
    try {
      localStorage.setItem(`${storageKey}:industry`, next);
    } catch {
      setError("This browser could only keep your industry for this visit.");
    }
  }

  async function saveLocation() {
    if (drawing || validation || !industry || working) return;
    const location: SavedLocation = {
      id: siteId,
      name: siteName,
      description: description.trim(),
      industry,
      shape,
      vertices,
      revision: original?.revision,
    };
    setWorking(true);
    try {
      const saved = sharedLocation(
        await api<SharedSite>(sitesPath, post(sitePayload(location))),
      );
      setLocations((items) => {
        const list = items ?? [];
        return list.some((item) => item.id === saved.id)
          ? list.map((item) => (item.id === saved.id ? saved : item))
          : [...list, saved];
      });
      setEditing(false);
      setDrawing(false);
      setOriginal(undefined);
      setSelected("");
      setMoving(false);
      setError("");
      setStatus(`${saved.name} saved.`);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 409) {
        const latest = await api<SharedSite[]>(sitesPath).catch(() => null);
        if (latest) setLocations(latest.map(sharedLocation));
      }
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not save the site. Your draft is open.",
      );
    } finally {
      setWorking(false);
    }
  }

  async function importBrowserSites() {
    setWorking(true);
    setError("");
    try {
      let batch: SharedSite[] = [];
      const upload = async (sites: SharedSite[]) => {
        const saved = await api<SharedSite[]>(
          `${sitesPath}/import`,
          post({ sites }),
        );
        const next = saved.map(sharedLocation);
        setLocations(next);
        setFocus(locationLayer(next));
        setSessionIndustry((current) => current || next.at(-1)?.industry || "");
      };
      for (const site of pendingImport) {
        const payload = sitePayload(site);
        if (
          batch.length &&
          (batch.length >= 100 ||
            new TextEncoder().encode(JSON.stringify([...batch, payload]))
              .length > 75_000)
        ) {
          await upload(batch);
          batch = [];
        }
        batch.push(payload);
      }
      if (batch.length) await upload(batch);
      setStatus("Browser sites imported into this enterprise.");
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not import browser sites.",
      );
    } finally {
      setWorking(false);
    }
  }

  async function useInAnalysis() {
    if (
      dirty &&
      !window.confirm("Discard unsaved changes and analyze the saved sites?")
    )
      return;
    setWorking(true);
    setError("");
    try {
      const siteIds = selectedSites.length
        ? selectedSites
        : (locations ?? []).map(({ id }) => id);
      const { id } = await api<{ id: string }>(
        `${sitesPath}/analysis-dataset`,
        post({ siteIds }),
      );
      router.push(`/enterprises/${enterpriseId}/analysis?source=${id}`);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not prepare sites for analysis.",
      );
    } finally {
      setWorking(false);
    }
  }

  function finishDrawing() {
    if (validation) {
      setError(validation);
      return;
    }
    setDrawing(false);
    setSelected("");
    setInsertAfter("");
    setError("");
  }

  const moveAnchor = moving && positions[0];
  function moveLocation(destination: Coordinate) {
    const [longitude, latitude] = positions[0];
    const next = vertices.map((vertex) => ({
      ...vertex,
      position: round([
        vertex.position[0] + destination[0] - longitude,
        vertex.position[1] + destination[1] - latitude,
      ]),
    }));
    const invalid = shapeError(
      shape,
      next.map((vertex) => vertex.position),
    );
    setMoving(false);
    setError(invalid ?? "");
    if (!invalid) setVertices(next);
  }

  function focusVertex(vertex: Vertex) {
    setFocus({
      id: "coordinate-builder-focus",
      name: "Coordinate preview",
      data: {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            geometry: { type: "Point", coordinates: vertex.position },
            properties: {},
          },
        ],
      },
    });
  }

  function selectVertex(id: string, zoom: boolean) {
    const vertex = vertices.find((item) => item.id === id);
    if (!vertex) return;
    setSelected(id);
    setInsertAfter("");
    setMoving(false);
    setError("");
    setStatus("");
    if (zoom) focusVertex(vertex);
  }

  function place(
    position: Coordinate,
    updateId?: string,
    zoom = false,
    after = insertAfter,
  ) {
    if (!validCoordinate(position)) {
      setError(
        "Enter a longitude from −180 to 180 and a latitude from −90 to 90.",
      );
      return;
    }
    const coordinate = round(position);
    const id = updateId || (shape === "point" ? vertices[0]?.id : undefined);
    if (
      vertices.some(
        (vertex) =>
          vertex.id !== id &&
          vertex.position[0] === coordinate[0] &&
          vertex.position[1] === coordinate[1],
      )
    ) {
      setError("There is already a vertex at that location.");
      return;
    }
    if (!id && vertices.length >= maxVertices) {
      setError(`Use at most ${maxVertices} vertices.`);
      return;
    }
    const next = { id: id ?? crypto.randomUUID(), position: coordinate };
    setVertices((items) => {
      if (id) return items.map((item) => (item.id === id ? next : item));
      const index = items.findIndex((item) => item.id === after);
      if (index < 0) return [...items, next];
      return [...items.slice(0, index + 1), next, ...items.slice(index + 1)];
    });
    if (!id) setInsertAfter("");
    setSelected(next.id);
    setError("");
    setStatus("");
    if (zoom) focusVertex(next);
  }

  function enterCoordinates(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    place(
      [Number(form.get("longitude")), Number(form.get("latitude"))],
      current?.id,
      true,
    );
  }

  function removeVertex(id: string) {
    setVertices((items) => items.filter((item) => item.id !== id));
    if (selected === id) setSelected("");
    if (insertAfter === id) setInsertAfter("");
    setError("");
    setStatus("");
  }

  function download(format: "csv" | "kml", all = false) {
    const title = all ? "Saved locations" : siteName;
    let content: string;
    try {
      content = all
        ? allCoordinatesFile(
            (locations ?? []).map((site) => ({
              ...site,
              vertices: site.vertices.map((vertex) => vertex.position),
            })),
            format,
          )
        : coordinateFile(
            {
              site_code: original?.site_code,
              name: siteName,
              description: description.trim(),
              industry,
              shape,
              vertices: positions,
            },
            format,
          );
    } catch (failure) {
      setStatus("");
      setError(failure instanceof Error ? failure.message : "Download failed.");
      return;
    }
    const filename =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "coordinates";
    const file = new Blob([content], {
      type:
        format === "csv"
          ? "text/csv; charset=utf-8"
          : "application/vnd.google-earth.kml+xml",
    });
    downloadFile(file, `${filename}.${format}`);
    setError("");
    setStatus(`Downloaded ${filename}.${format}.`);
  }

  const handles: MapHandle[] = [];
  for (const [index, location] of (locations ?? []).entries()) {
    if (original?.id === location.id) continue;
    const points = location.vertices.map((vertex) => vertex.position);
    const center: Coordinate = [
      points.reduce((sum, point) => sum + point[0], 0) / points.length,
      points.reduce((sum, point) => sum + point[1], 0) / points.length,
    ];
    handles.push({
      position: center,
      label: `Edit ${location.name}`,
      kind: "site",
      number: index + 1,
      onClick: drawing ? undefined : () => openLocation(location),
    });
  }
  if (editing && !moving) {
    if (drawing && shape === "area" && vertices.length >= 3) {
      handles.push({
        position: vertices[0].position,
        label: "Close area",
        kind: "vertex",
        onClick: finishDrawing,
      });
    }
    if (!drawing) {
      for (const [index, vertex] of vertices.entries()) {
        handles.push({
          position: vertex.position,
          label: shape === "point" ? "Move asset" : `Move vertex ${index + 1}`,
          kind: "vertex",
          onClick: () => selectVertex(vertex.id, false),
          onMove: (position) => place(position, vertex.id),
        });
        const next =
          vertices[index + 1] ?? (shape === "area" ? vertices[0] : undefined);
        if (!next || vertices.length >= maxVertices || next === vertex)
          continue;
        const midpoint: Coordinate = [
          (vertex.position[0] + next.position[0]) / 2,
          (vertex.position[1] + next.position[1]) / 2,
        ];
        handles.push({
          position: midpoint,
          label: `Add vertex after vertex ${index + 1}`,
          kind: "edge",
          onClick: () => place(midpoint, undefined, false, vertex.id),
          onMove: (position) => place(position, undefined, false, vertex.id),
        });
      }
    }
  }

  const mapInstruction = moving
    ? "Drag the blue marker to move the entire shape."
    : insertAfter
      ? "Click the map to insert the vertex."
      : drawing
        ? shape === "area"
          ? "Click to place corners. Click the first corner to close the area."
          : shape === "line"
            ? "Click to place vertices. Double-click the final point to finish."
            : "Click to place the asset. Double-click to confirm."
        : (validation ??
          (shape === "point"
            ? "Drag the marker to adjust the asset."
            : "Drag a corner to reshape the site. Drag an edge handle to add a vertex."));

  return (
    <>
      <div className="page-heading coordinate-heading">
        <div>
          <h1>Coordinate Builder</h1>
          <p>Draw, save, and export areas, lines, and assets.</p>
        </div>
        <label className="coordinate-industry">
          <span id={industryLabel}>Industry</span>
          <select
            aria-labelledby={industryLabel}
            disabled={!locations || editing || working}
            value={industry}
            onChange={(event) => selectIndustry(event.target.value)}
          >
            <option value="" disabled>
              Choose an industry
            </option>
            {industries.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="coordinate-workspace">
        <div className="coordinate-main" inert={working} aria-busy={working}>
          <section
            className={`panel coordinate-stage${drawing ? " coordinate-drawing" : ""}`}
            aria-label="Coordinate map"
          >
            <div className="coordinate-stage-header">
              <div>
                <h2>
                  {!editing
                    ? "Site map"
                    : drawing
                      ? "Draw a location"
                      : original
                        ? "Edit location"
                        : "Review location"}
                </h2>
                {editing && (
                  <p className="coordinate-map-instructions">
                    {mapInstruction}
                  </p>
                )}
                {area && (
                  <p className="coordinate-area">
                    Estimated area <strong>{area}</strong>
                  </p>
                )}
                {!editing && locations && !sessionIndustry && (
                  <p className="coordinate-map-instructions">
                    Choose an industry to start drawing.
                  </p>
                )}
              </div>
              <div className="coordinate-toolbar">
                {!editing ? (
                  <button
                    type="button"
                    disabled={!locations || !sessionIndustry}
                    onClick={() => openLocation()}
                  >
                    {locations?.length ? "Add location" : "Draw on map"}
                  </button>
                ) : (
                  <>
                    {!drawing && shape !== "point" && !validation && (
                      <button
                        type="button"
                        className="secondary"
                        aria-pressed={moving}
                        onClick={() => {
                          setMoving(!moving);
                          setInsertAfter("");
                          setError("");
                        }}
                      >
                        {moving ? "Cancel move" : "Move entire shape"}
                      </button>
                    )}
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => openLocation(undefined, false)}
                    >
                      Cancel
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="secondary"
                  disabled={!layers.some((layer) => layer.data.features.length)}
                  onClick={() =>
                    setFocus({
                      ...draftLayer,
                      data: {
                        type: "FeatureCollection",
                        features:
                          editing && vertices.length
                            ? draftLayer.data.features
                            : layers.flatMap((layer) => layer.data.features),
                      },
                    })
                  }
                >
                  {editing && vertices.length
                    ? "Fit drawing on map"
                    : "Fit locations on map"}
                </button>
              </div>
            </div>
            {editing && (
              <div className="coordinate-site-fields">
                {original?.site_code && (
                  <p className="coordinate-code">
                    Site code <strong>{original.site_code}</strong>
                  </p>
                )}
                <label>
                  Site name
                  <input
                    value={name}
                    maxLength={100}
                    onChange={(event) => setName(event.target.value)}
                    placeholder={siteName}
                  />
                </label>
                <label>
                  <span id={geometryLabel}>Geometry</span>
                  <select
                    aria-labelledby={geometryLabel}
                    value={shape}
                    onChange={(event) => {
                      const next = event.target.value as Shape;
                      if (next === "point" && vertices.length > 1) {
                        setError(
                          "Remove extra vertices before switching to Asset.",
                        );
                        return;
                      }
                      setShape(next);
                      setMoving(false);
                      setInsertAfter("");
                      setError("");
                      setStatus("");
                    }}
                  >
                    {(Object.keys(geometryLabels) as Shape[]).map((item) => (
                      <option key={item} value={item}>
                        {geometryLabels[item]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="coordinate-description">
                  <span id={descriptionLabel}>Description (optional)</span>
                  <textarea
                    aria-labelledby={descriptionLabel}
                    value={description}
                    maxLength={10000}
                    rows={2}
                    onChange={(event) => setDescription(event.target.value)}
                  />
                </label>
              </div>
            )}
            <DatasetMap
              layers={layers}
              focus={focus}
              result={null}
              satelliteEnabled
              handles={handles}
              pointEditor={
                editing && moveAnchor
                  ? {
                      position: moveAnchor,
                      onMove: moveLocation,
                      label: "Drag to move entire shape",
                    }
                  : undefined
              }
              onCoordinateDoubleClick={
                drawing && shape !== "area" ? finishDrawing : undefined
              }
              onCoordinateClick={(position, id) => {
                if (!editing) {
                  const location = locations?.find((item) => item.id === id);
                  if (location) openLocation(location);
                  return;
                }
                if (moving) return;
                if (id && vertices.some((vertex) => vertex.id === id)) {
                  if (
                    drawing &&
                    shape === "area" &&
                    id === vertices[0]?.id &&
                    vertices.length >= 3
                  )
                    finishDrawing();
                  else selectVertex(id, false);
                } else if (drawing || insertAfter) place(position);
              }}
            />

            {editing && (
              <div className="coordinate-stage-footer">
                <div className="coordinate-toolbar">
                  <button
                    type="button"
                    className="secondary"
                    disabled={
                      Boolean(validation) || !industry || !original?.site_code
                    }
                    title={
                      original?.site_code
                        ? undefined
                        : "Save the site to assign a site code"
                    }
                    onClick={() => download("csv")}
                  >
                    Download CSV
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={Boolean(validation) || !industry}
                    onClick={() => download("kml")}
                  >
                    Download KML
                  </button>
                </div>
                {drawing ? (
                  <button
                    type="button"
                    disabled={Boolean(validation)}
                    onClick={finishDrawing}
                  >
                    Finish drawing
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(validation) || !industry}
                    onClick={saveLocation}
                  >
                    {original ? "Save changes" : "Save location"}
                  </button>
                )}
              </div>
            )}
            {(error || status) && (
              <div className="coordinate-feedback">
                {error && <p role="alert">{error}</p>}
                {status && <p role="status">{status}</p>}
              </div>
            )}
          </section>
          {editing && (
            <details className="panel coordinate-manual">
              <summary>
                Manual coordinates{" "}
                <span>
                  {vertices.length} {vertices.length === 1 ? "point" : "points"}
                </span>
              </summary>
              <div className="coordinate-manual-content">
                {vertices.length > 0 && (
                  <div className="coordinate-vertex-list">
                    <h3>{shape === "point" ? "Asset" : "Vertices"}</h3>
                    <ol className="coordinate-vertices">
                      {vertices.map((vertex, index) => (
                        <li key={vertex.id}>
                          <button
                            className="secondary"
                            type="button"
                            aria-pressed={
                              selected === vertex.id ||
                              insertAfter === vertex.id
                            }
                            onClick={() => selectVertex(vertex.id, true)}
                          >
                            {shape === "point"
                              ? "Location"
                              : `Vertex ${index + 1}`}
                            <small>
                              {vertex.position[0].toFixed(5)},{" "}
                              {vertex.position[1].toFixed(5)}
                            </small>
                          </button>
                          <button
                            type="button"
                            className="secondary"
                            aria-label={`Remove ${shape === "point" ? "location" : `vertex ${index + 1}`}`}
                            onClick={() => removeVertex(vertex.id)}
                          >
                            Remove
                          </button>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
                <form
                  key={
                    current
                      ? `${current.id}:${current.position.join(",")}`
                      : "add"
                  }
                  onSubmit={enterCoordinates}
                >
                  <h3>{current ? "Edit coordinates" : "Add a point"}</h3>
                  <div className="coordinate-inputs">
                    <label>
                      Longitude
                      <input
                        name="longitude"
                        type="number"
                        step="any"
                        min="-180"
                        max="180"
                        defaultValue={current?.position[0]}
                        required
                      />
                    </label>
                    <label>
                      Latitude
                      <input
                        name="latitude"
                        type="number"
                        step="any"
                        min="-90"
                        max="90"
                        defaultValue={current?.position[1]}
                        required
                      />
                    </label>
                  </div>
                  <div className="scenario-actions">
                    <button type="submit">
                      {current ? "Update coordinates" : "Add coordinates"}
                    </button>
                    {current && shape !== "point" && (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => setSelected("")}
                      >
                        New vertex
                      </button>
                    )}
                    {current && shape !== "point" && (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => {
                          setMoving(false);
                          setInsertAfter(current.id);
                          setSelected("");
                        }}
                      >
                        Insert after vertex
                      </button>
                    )}
                  </div>
                </form>
              </div>
            </details>
          )}
        </div>
        <aside
          className="panel coordinate-rail"
          aria-label="Saved locations"
          inert={working}
        >
          <div className="coordinate-location-header">
            <h2>Saved locations</h2>
            {locations && (
              <span className="coordinate-count">{locations.length}</span>
            )}
          </div>
          {!locations && error && (
            <button
              type="button"
              className="secondary"
              onClick={() => setLoadAttempt((value) => value + 1)}
            >
              Retry loading sites
            </button>
          )}
          {locations && pendingImport.length > 0 && (
            <button
              className="coordinate-import secondary"
              type="button"
              onClick={() => void importBrowserSites()}
            >
              Import browser sites ({pendingImport.length})
            </button>
          )}
          {locations?.length ? (
            <ul className="coordinate-locations">
              {locations.map((location, index) => (
                <li key={location.id}>
                  <input
                    type="checkbox"
                    aria-label={`Select ${location.name} for analysis`}
                    checked={selectedSites.includes(location.id)}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setSelectedSites((ids) =>
                        checked
                          ? [...ids, location.id]
                          : ids.filter((id) => id !== location.id),
                      );
                    }}
                  />
                  <button
                    type="button"
                    className="secondary"
                    aria-pressed={editing && original?.id === location.id}
                    onClick={() => {
                      if (original?.id !== location.id) openLocation(location);
                    }}
                  >
                    <span className="coordinate-site-number" aria-hidden="true">
                      {index + 1}
                    </span>
                    <span className="coordinate-site-label">
                      <strong>{location.name}</strong>
                      <small className="coordinate-code-value">
                        {location.site_code}
                      </small>
                      <small>
                        {geometryLabels[location.shape]} · {location.industry}
                      </small>
                      {savedAreas.has(location.id) && (
                        <small>
                          Estimated area {savedAreas.get(location.id)}
                        </small>
                      )}
                    </span>
                    <span className="coordinate-site-arrow" aria-hidden="true">
                      ›
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            locations && (
              <p className="coordinate-empty">
                Draw and save a site to add it here.
              </p>
            )
          )}
          {Boolean(locations?.length) && (
            <div className="coordinate-bulk-export">
              <button
                type="button"
                className="coordinate-analyze"
                onClick={() => void useInAnalysis()}
              >
                {selectedSites.length
                  ? `Analyze selected sites (${selectedSites.length})`
                  : "Analyze all sites"}
              </button>
              <h3>Download all sites</h3>
              <div className="coordinate-toolbar">
                <button
                  type="button"
                  className="secondary"
                  aria-label="Download all sites as CSV"
                  onClick={() => download("csv", true)}
                >
                  CSV
                </button>
                <button
                  type="button"
                  className="secondary"
                  aria-label="Download all sites as KML"
                  onClick={() => download("kml", true)}
                >
                  KML
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
