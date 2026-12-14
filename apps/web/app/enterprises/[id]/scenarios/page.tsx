"use client";

import { useParams } from "next/navigation";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { api, apiResponse, post } from "../../../account-api";
import {
  type DatasetFeatures,
  DatasetMap,
  type MapLayer,
} from "../../../datasets/dataset-map";
import { featureLabel } from "../../../datasets/feature-label";
import type {
  AnalysisInput,
  AnalysisResult,
} from "../../../datasets/spatial-analysis";

interface Dataset {
  id: string;
  name: string;
}
interface Scenario {
  id: string;
  name: string;
  base_dataset_id: string;
}
interface Comparison {
  before: AnalysisResult;
  after: AnalysisResult;
}
type Position = [number, number];

export default function ScenariosPage() {
  const { id } = useParams<{ id: string }>();
  return <Scenarios key={id} enterpriseId={id} />;
}

function Scenarios({ enterpriseId }: { enterpriseId: string }) {
  const base = `/enterprises/${enterpriseId}`;
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [active, setActive] = useState<Scenario>();
  const [original, setOriginal] = useState<DatasetFeatures>();
  const [proposed, setProposed] = useState<DatasetFeatures>();
  const [focus, setFocus] = useState<MapLayer | null>(null);
  const [reference, setReference] = useState<MapLayer>();
  const [comparison, setComparison] = useState<Comparison>();
  const [view, setView] = useState<"before" | "after">("after");
  const [pointId, setPointId] = useState("");
  const [position, setPosition] = useState<Position | null>(null);
  const [operation, setOperation] =
    useState<AnalysisInput["operation"]>("intersection");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    const options = { signal: abort.signal };
    void Promise.all([
      api<Dataset[]>(`${base}/datasets`, options),
      api<Scenario[]>(`${base}/scenarios`, options),
    ])
      .then(([available, saved]) => {
        setDatasets(available);
        setScenarios(saved);
      })
      .catch((failure: unknown) => {
        if (!abort.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : "Unable to load scenarios",
          );
      })
      .finally(() => {
        if (!abort.signal.aborted) setBusy(false);
      });
    return () => abort.abort();
  }, [base]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Scenario request failed",
      );
    } finally {
      setBusy(false);
    }
  }

  const scenarioPath = active ? `${base}/scenarios/${active.id}` : "";
  const points =
    proposed?.features.filter((feature) => feature.geometry.type === "Point") ??
    [];
  const current = points.find((feature) => feature.id === pointId);
  const currentPosition = current?.geometry.coordinates as Position | undefined;
  const originalPosition = original?.features.find(
    (feature) => feature.id === pointId,
  )?.geometry.coordinates as Position | undefined;
  const dirty = Boolean(
    position &&
      currentPosition &&
      position.some((value, index) => value !== currentPosition[index]),
  );
  const shown = view === "before" ? original : proposed;
  const layers = useMemo<MapLayer[]>(() => {
    if (!active || !shown) return [];
    const own = {
      id: active.base_dataset_id,
      name: view === "before" ? "Original positions" : "Proposed positions",
      data: shown,
    };
    return reference ? [own, reference] : [own];
  }, [active, shown, view, reference]);
  const pointEditor = useMemo(
    () =>
      view === "after" &&
      position &&
      !busy &&
      position.every(Number.isFinite) &&
      Math.abs(position[0]) <= 180 &&
      Math.abs(position[1]) <= 90
        ? { position, onMove: setPosition }
        : undefined,
    [view, position, busy],
  );

  async function open(scenario: Scenario) {
    const [before, after] = await Promise.all([
      api<DatasetFeatures>(
        `${base}/datasets/${scenario.base_dataset_id}/features`,
      ),
      api<DatasetFeatures>(`${base}/scenarios/${scenario.id}/features`),
    ]);
    setActive(scenario);
    setOriginal(before);
    setProposed(after);
    setFocus({
      id: scenario.base_dataset_id,
      name: scenario.name,
      data: after,
    });
    setComparison(undefined);
    setReference(undefined);
    setPointId("");
    setPosition(null);
    setView("after");
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void run(async () => {
      const scenario = await api<Scenario>(
        `${base}/scenarios`,
        post({ name: data.get("name"), datasetId: data.get("dataset") }),
      );
      setScenarios((items) => [scenario, ...items]);
      form.reset();
      await open(scenario);
    });
  }

  function focusPoint(feature?: DatasetFeatures["features"][number]) {
    if (active && feature)
      setFocus({
        id: active.base_dataset_id,
        name: active.name,
        data: { type: "FeatureCollection", features: [feature] },
      });
  }

  function selectPoint(id: string) {
    const feature = points.find((item) => item.id === id);
    setPointId(id);
    setPosition(feature ? (feature.geometry.coordinates as Position) : null);
    setView("after");
    focusPoint(feature);
  }

  function showView(next: "before" | "after") {
    setView(next);
    const data = next === "before" ? original : proposed;
    focusPoint(data?.features.find((feature) => feature.id === pointId));
  }

  function saveMove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pointId || !position) return;
    void run(async () => {
      await api(`${scenarioPath}/features/${pointId}`, {
        ...post({ longitude: position[0], latitude: position[1] }),
        method: "PATCH",
      });
      setComparison(undefined);
      setReference(undefined);
      const data = await api<DatasetFeatures>(`${scenarioPath}/features`);
      setProposed(data);
      const saved = data.features.find((item) => item.id === pointId);
      if (saved) {
        setPosition(saved.geometry.coordinates as Position);
        setView("after");
        focusPoint(saved);
      }
    });
  }

  function compare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const dataset = datasets.find((item) => item.id === data.get("reference"));
    if (!dataset) return;
    void run(async () => {
      const [next, features] = await Promise.all([
        api<Comparison>(
          `${scenarioPath}/compare`,
          post({
            targetDatasetId: dataset.id,
            operation,
            distanceMeters:
              operation === "proximity"
                ? Number(data.get("distance"))
                : undefined,
          }),
        ),
        api<DatasetFeatures>(`${base}/datasets/${dataset.id}/features`),
      ]);
      setComparison(next);
      setReference({ ...dataset, data: features });
    });
  }

  function download(format: "csv" | "geojson") {
    void run(async () => {
      const response = await apiResponse(`${scenarioPath}/export/${format}`);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `scenario-${active?.id}.${format}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  const beforeIds = new Set(comparison?.before.matchedFeatureIds);
  const afterIds = new Set(comparison?.after.matchedFeatureIds);
  const gained =
    proposed?.features.filter(
      (feature) =>
        typeof feature.id === "string" &&
        afterIds.has(feature.id) &&
        !beforeIds.has(feature.id),
    ) ?? [];
  const lost =
    proposed?.features.filter(
      (feature) =>
        typeof feature.id === "string" &&
        beforeIds.has(feature.id) &&
        !afterIds.has(feature.id),
    ) ?? [];
  function names(features: DatasetFeatures["features"]) {
    return features
      .map(
        (feature) =>
          featureLabel(
            feature.properties,
            proposed?.features.indexOf(feature) ?? 0,
          ).text,
      )
      .join(", ");
  }

  return (
    <>
      <div className="page-heading">
        <h1>Scenarios</h1>
        <p>Test proposed locations against the same reference dataset.</p>
      </div>
      <div className="workspace-grid">
        <section className="panel workspace-controls">
          {busy && <p role="status">Working…</p>}
          {error && <p role="alert">{error}</p>}
          {scenarios.length > 0 && (
            <label>
              Saved scenario
              <select
                value={active?.id ?? ""}
                disabled={busy || dirty}
                onChange={(event) => {
                  const selected = scenarios.find(
                    (item) => item.id === event.target.value,
                  );
                  if (selected) void run(() => open(selected));
                }}
              >
                <option value="" disabled>
                  Choose a scenario
                </option>
                {scenarios.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <details open={!active || undefined}>
            <summary>Create a scenario</summary>
            {datasets.length ? (
              <form onSubmit={create}>
                <label>
                  Scenario name
                  <input name="name" required maxLength={100} />
                </label>
                <label>
                  Base dataset
                  <select name="dataset" defaultValue="" required>
                    <option value="" disabled>
                      Choose a dataset
                    </option>
                    {datasets.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="submit" disabled={busy || dirty}>
                  Create scenario
                </button>
              </form>
            ) : (
              <p>Upload a dataset on the Datasets page first.</p>
            )}
          </details>
          {active && (
            <>
              <h2>{active.name}</h2>
              <div className="scenario-actions">
                <button
                  type="button"
                  className="secondary"
                  aria-pressed={view === "before"}
                  onClick={() => showView("before")}
                >
                  Original
                </button>
                <button
                  type="button"
                  className="secondary"
                  aria-pressed={view === "after"}
                  onClick={() => showView("after")}
                >
                  Proposed
                </button>
              </div>
              {points.length ? (
                <form onSubmit={saveMove}>
                  <label>
                    Point to move
                    <select
                      value={pointId}
                      disabled={dirty || busy}
                      onChange={(event) => selectPoint(event.target.value)}
                    >
                      <option value="">Choose a point</option>
                      {points.map((item, index) => (
                        <option key={item.id} value={item.id}>
                          {featureLabel(item.properties, index).text}
                        </option>
                      ))}
                    </select>
                  </label>
                  {position && (
                    <>
                      <small>
                        Drag the blue marker or enter new coordinates.
                      </small>
                      <label>
                        Longitude
                        <input
                          aria-label="Proposed longitude"
                          type="number"
                          min="-180"
                          max="180"
                          step="any"
                          required
                          value={Number.isNaN(position[0]) ? "" : position[0]}
                          onChange={(event) => {
                            setPosition([
                              event.target.valueAsNumber,
                              position[1],
                            ]);
                            setView("after");
                          }}
                        />
                      </label>
                      <label>
                        Latitude
                        <input
                          aria-label="Proposed latitude"
                          type="number"
                          min="-90"
                          max="90"
                          step="any"
                          required
                          value={Number.isNaN(position[1]) ? "" : position[1]}
                          onChange={(event) => {
                            setPosition([
                              position[0],
                              event.target.valueAsNumber,
                            ]);
                            setView("after");
                          }}
                        />
                      </label>
                      <div className="scenario-actions">
                        <button type="submit" disabled={!dirty || busy}>
                          Save location
                        </button>
                        {dirty && (
                          <button
                            className="secondary"
                            type="button"
                            onClick={() => setPosition(currentPosition ?? null)}
                          >
                            Discard edit
                          </button>
                        )}
                        {!dirty &&
                          originalPosition &&
                          currentPosition &&
                          originalPosition.some(
                            (value, index) => value !== currentPosition[index],
                          ) && (
                            <button
                              className="secondary"
                              type="button"
                              onClick={() => setPosition(originalPosition)}
                            >
                              Use original coordinates
                            </button>
                          )}
                      </div>
                    </>
                  )}
                </form>
              ) : (
                <p>This dataset has no movable points.</p>
              )}
              <form key={active.id} onSubmit={compare}>
                <h2>Compare positions</h2>
                <label>
                  Reference dataset
                  <select name="reference" defaultValue="" required>
                    <option value="" disabled>
                      Choose a dataset
                    </option>
                    {datasets
                      .filter((item) => item.id !== active.base_dataset_id)
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Operation
                  <select
                    value={operation}
                    onChange={(event) =>
                      setOperation(
                        event.target.value === "proximity"
                          ? "proximity"
                          : "intersection",
                      )
                    }
                  >
                    <option value="intersection">Intersection</option>
                    <option value="proximity">Proximity</option>
                  </select>
                </label>
                {operation === "proximity" && (
                  <label>
                    Distance in metres
                    <input
                      type="number"
                      name="distance"
                      required
                      min="1"
                      max="1000000"
                      step="any"
                      defaultValue="1000"
                    />
                  </label>
                )}
                <button type="submit" disabled={dirty || busy}>
                  Compare before and after
                </button>
              </form>
              {comparison && (
                <section
                  className="analysis-result"
                  aria-label="Scenario comparison"
                >
                  <p role="status">
                    <strong>
                      Original: {beforeIds.size} matched · Proposed:{" "}
                      {afterIds.size} matched
                    </strong>
                  </p>
                  <p>
                    {comparison.before.operation === "intersection"
                      ? "Intersection"
                      : `Within ${comparison.before.distanceMeters.toLocaleString()} m`}{" "}
                    · {reference?.name}
                  </p>
                  {gained.length > 0 && <p>New matches: {names(gained)}</p>}
                  {lost.length > 0 && <p>No longer match: {names(lost)}</p>}
                  {!gained.length && !lost.length && (
                    <p>The same source features matched.</p>
                  )}
                </section>
              )}
              <h2>Export proposed dataset</h2>
              <div className="scenario-actions">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => download("geojson")}
                  disabled={busy || dirty}
                >
                  Download GeoJSON
                </button>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => download("csv")}
                  disabled={
                    busy ||
                    dirty ||
                    !proposed ||
                    points.length !== proposed.features.length
                  }
                >
                  Download CSV
                </button>
              </div>
            </>
          )}
        </section>
        <section className="panel map-panel" aria-label="Scenario map">
          <DatasetMap
            layers={layers}
            focus={focus}
            result={comparison?.[view] ?? null}
            pointEditor={pointEditor}
          />
        </section>
      </div>
    </>
  );
}
