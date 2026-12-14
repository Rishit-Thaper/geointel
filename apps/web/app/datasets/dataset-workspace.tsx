"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { ApiError, api, apiResponse, post } from "../account-api";
import { downloadFile } from "../download-file";
import { useWorkspace } from "../workspace";
import { type DatasetFeatures, DatasetMap, type MapLayer } from "./dataset-map";
import { featureLabel } from "./feature-label";
import { proximityConnections } from "./proximity-connections";
import {
  ReferenceLayerDetails,
  ReferenceLayerFields,
  type ReferenceLayerMetadata,
} from "./reference-layer";
import {
  type AnalysisInput,
  type AnalysisResult,
  type NamedAnalysisResult,
  SpatialAnalysis,
} from "./spatial-analysis";

interface Dataset extends ReferenceLayerMetadata {
  id: string;
  name: string;
  format: "csv" | "geojson";
  feature_count: number;
}

interface SessionSummary {
  id: string;
  name: string;
  created_at: string;
  operation: AnalysisInput["operation"];
}

interface SavedSession extends Omit<SessionSummary, "operation"> {
  result: AnalysisResult;
}

type AnalysisJob =
  | { id: string; status: "queued" | "running" }
  | { status: "completed"; result: AnalysisResult }
  | { status: "failed"; error: string };

export function DatasetWorkspace({
  enterpriseId,
  mode,
  initialSource,
}: {
  enterpriseId: string;
  mode: "datasets" | "analysis";
  initialSource?: string;
}) {
  const path = `/enterprises/${enterpriseId}/datasets`;
  const analysisPath = `/enterprises/${enterpriseId}/analysis`;
  const isAnalysis = mode === "analysis";
  const { account, registerLeaveGuard } = useWorkspace();
  const jobStorageKey = `geointel:analysis-job:${account?.id}:${enterpriseId}`;
  const [pendingJob, setPendingJob] = useState<string | null>(null);
  const [analysisProgress, setAnalysisProgress] = useState("");
  const analysisRequest = useRef<AbortController | null>(null);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [opened, setOpened] = useState<SessionSummary | null>(null);
  const [editorKey, setEditorKey] = useState(0);
  const leaveDialog = useRef<HTMLDialogElement>(null);
  const mapPanel = useRef<HTMLElement>(null);
  const pendingLeave = useRef<(() => void) | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const referenceDialog = useRef<HTMLDialogElement>(null);
  const [referenceDataset, setReferenceDataset] = useState<Dataset | null>(
    null,
  );
  const [referenceError, setReferenceError] = useState("");

  const [layers, setLayers] = useState<MapLayer[]>([]);
  const [focus, setFocus] = useState<MapLayer | null>(null);
  const [result, setResult] = useState<NamedAnalysisResult | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    setBusy(true);
    setError("");
    setLoadFailed(false);
    void (async () => {
      try {
        const [entries, saved] = await Promise.all([
          api<Dataset[]>(path, options),
          isAnalysis
            ? api<SessionSummary[]>(`${analysisPath}/sessions`, options)
            : Promise.resolve([]),
        ]);
        setDatasets(entries);
        setSessions(saved);
        const [first] = entries;
        if (first && !isAnalysis) {
          const data = await api<DatasetFeatures>(
            `${path}/${first.id}/features`,
            options,
          );
          const layer = { id: first.id, name: first.name, data };
          setLayers([layer]);
          setFocus(layer);
        }
      } catch (failure) {
        if (!controller.signal.aborted) {
          setLoadFailed(true);
          setError(
            failure instanceof Error
              ? failure.message
              : "Unable to load datasets",
          );
        }
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    })();
    return () => controller.abort();
  }, [path, analysisPath, isAnalysis, loadAttempt]);

  useEffect(() => {
    if (referenceDataset && !referenceDialog.current?.open)
      referenceDialog.current?.showModal();
  }, [referenceDataset]);

  function promptToLeave(next: () => void) {
    if (leaveDialog.current?.open) return;
    pendingLeave.current = next;
    setSaveError("");
    leaveDialog.current?.querySelector("form")?.reset();
    leaveDialog.current?.showModal();
  }

  const hasUnsavedResult = Boolean(result && !opened);
  useEffect(() => {
    if (!hasUnsavedResult) return;
    const unregister = registerLeaveGuard(promptToLeave);
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      unregister();
      window.removeEventListener("beforeunload", warn);
    };
  }, [hasUnsavedResult, registerLeaveGuard]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Dataset request failed",
      );
    } finally {
      setBusy(false);
    }
  }

  async function loadLayer(dataset: Dataset, signal?: AbortSignal) {
    const data = await api<DatasetFeatures>(`${path}/${dataset.id}/features`, {
      signal,
    });
    return { id: dataset.id, name: dataset.name, data };
  }

  async function show(dataset: Dataset) {
    const layer = await loadLayer(dataset);
    setLayers((current) => [...current, layer]);
    setFocus(layer);
  }

  function focusFeature(datasetId: string, featureId: string) {
    const dataset = datasets.find((item) => item.id === datasetId);
    if (!dataset) return;
    const visible = layers.find((layer) => layer.id === datasetId);
    void run(async () => {
      const layer = visible ?? (await loadLayer(dataset));
      const feature = layer.data.features.find((item) => item.id === featureId);
      if (!feature) throw new Error("This feature is unavailable on the map.");
      if (!visible) setLayers((current) => [...current, layer]);
      setFocus({ ...layer, data: { ...layer.data, features: [feature] } });
      const panel = mapPanel.current;
      if (panel && getComputedStyle(panel).position !== "sticky")
        panel.scrollIntoView({ block: "nearest" });
    });
  }

  async function displayAnalysis(
    analysis: AnalysisResult,
    signal?: AbortSignal,
  ) {
    const sources = datasets.filter(
      (dataset) =>
        dataset.id === analysis.sourceDatasetId ||
        dataset.id === analysis.targetDatasetId,
    );
    const additions = await Promise.all(
      sources
        .filter((dataset) => !layers.some((layer) => layer.id === dataset.id))
        .map((dataset) => loadLayer(dataset, signal)),
    );
    if (signal?.aborted) return;
    const visible = [
      ...layers.filter((layer) =>
        sources.some((dataset) => dataset.id === layer.id),
      ),
      ...additions,
    ];
    setLayers(visible);
    const source = visible.find(
      (layer) => layer.id === analysis.sourceDatasetId,
    );
    if (source) {
      const ids = new Set(analysis.matchedFeatureIds);
      const features = source.data.features.filter(
        (feature) => typeof feature.id === "string" && ids.has(feature.id),
      );
      const { references } = proximityConnections(visible, analysis);
      setFocus(
        features.length
          ? {
              ...source,
              data: {
                ...source.data,
                features: [...features, ...references],
              },
            }
          : { ...source },
      );
    }
    const featureNames = new Map<string, string>();
    for (const layer of visible) {
      if (
        layer.id !== analysis.sourceDatasetId &&
        layer.id !== analysis.targetDatasetId
      )
        continue;
      for (const [index, feature] of layer.data.features.entries()) {
        if (typeof feature.id !== "string") continue;
        const label = featureLabel(feature.properties, index).text;
        const code = feature.properties?.site_code;
        featureNames.set(
          feature.id,
          typeof code === "string" && code.trim()
            ? `${label} · ${code}`
            : label,
        );
      }
    }
    setResult({ ...analysis, featureNames });
  }

  useEffect(() => {
    if (!isAnalysis || !account?.id) return;
    try {
      setPendingJob(sessionStorage.getItem(jobStorageKey));
    } catch {
      // Analysis still works when browser storage is disabled.
    }
    return () => analysisRequest.current?.abort();
  }, [isAnalysis, account?.id, jobStorageKey]);

  function rememberJob(id: string | null) {
    setPendingJob(id);
    try {
      if (id) sessionStorage.setItem(jobStorageKey, id);
      else sessionStorage.removeItem(jobStorageKey);
    } catch {
      // The current page can still keep polling.
    }
  }

  function analyze(input: AnalysisInput | string) {
    const controller = new AbortController();
    analysisRequest.current?.abort();
    analysisRequest.current = controller;
    const { signal } = controller;
    void run(async () => {
      setAnalysisProgress("Submitting analysis…");
      try {
        const jobPath = `${analysisPath}/jobs`;
        let job: AnalysisJob =
          typeof input === "string"
            ? await api<AnalysisJob>(`${jobPath}/${input}`, { signal })
            : await api<AnalysisJob>(jobPath, { ...post(input), signal });
        const deadline = Date.now() + 180_000;
        while (job.status === "queued" || job.status === "running") {
          const id = job.id;
          rememberJob(id);
          setAnalysisProgress(
            job.status === "queued"
              ? "Analysis queued…"
              : "Running spatial analysis…",
          );
          if (Date.now() >= deadline)
            throw new Error(
              "Analysis is still pending. Check the result again in a moment.",
            );
          await new Promise<void>((resolve) =>
            window.setTimeout(resolve, 2500),
          );
          if (signal.aborted) return;
          job = await api<AnalysisJob>(`${jobPath}/${id}`, { signal });
        }
        if (job.status === "failed") {
          rememberJob(null);
          throw new Error(job.error ?? "Analysis failed.");
        }
        if (job.status === "completed") {
          await displayAnalysis(job.result, signal);
          if (!signal.aborted) rememberJob(null);
        }
      } catch (failure) {
        if (signal.aborted) return;
        if (
          typeof input === "string" &&
          failure instanceof ApiError &&
          failure.status === 404
        )
          rememberJob(null);
        throw failure;
      } finally {
        if (analysisRequest.current === controller) {
          analysisRequest.current = null;
          setAnalysisProgress("");
        }
      }
    });
  }

  function downloadReport() {
    if (!result) return;
    const { sourceDatasetId, targetDatasetId, operation } = result;
    void run(async () => {
      const response = await apiResponse(
        `${analysisPath}/report`,
        post({
          sourceDatasetId,
          targetDatasetId,
          operation,
          distanceMeters:
            result.operation === "proximity"
              ? result.distanceMeters
              : undefined,
        }),
      );
      downloadFile(await response.blob(), "analysis-report.csv");
    });
  }

  function requestSessionChange(next: () => void) {
    if (hasUnsavedResult) promptToLeave(next);
    else next();
  }

  function newSession() {
    requestSessionChange(() => {
      setResult(null);
      setOpened(null);
      setLayers([]);
      setFocus(null);
      setError("");
      setEditorKey((value) => value + 1);
    });
  }

  function openSession(id: string) {
    requestSessionChange(() => {
      void run(async () => {
        const session = await api<SavedSession>(
          `${analysisPath}/sessions/${id}`,
        );
        await displayAnalysis(session.result);
        setOpened({
          id: session.id,
          name: session.name,
          created_at: session.created_at,
          operation: session.result.operation,
        });
      });
    });
  }

  function leaveSession() {
    const next = pendingLeave.current;
    pendingLeave.current = null;
    leaveDialog.current?.close();
    setResult(null);
    setLayers([]);
    setFocus(null);
    next?.();
  }

  async function saveAndLeave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!result || saving) return;
    const name = String(
      new FormData(event.currentTarget).get("name") ?? "",
    ).trim();
    if (!name) {
      setSaveError("Enter a session name.");
      return;
    }
    const { sourceDatasetId, targetDatasetId, operation } = result;
    setSaving(true);
    setSaveError("");
    try {
      const session = await api<SavedSession>(
        `${analysisPath}/sessions`,
        post({
          name,
          sourceDatasetId,
          targetDatasetId,
          operation,
          distanceMeters:
            result.operation === "proximity"
              ? result.distanceMeters
              : undefined,
        }),
      );
      setSessions((items) => [
        {
          id: session.id,
          name: session.name,
          created_at: session.created_at,
          operation,
        },
        ...items,
      ]);
      leaveSession();
    } catch (failure) {
      setSaveError(
        failure instanceof Error
          ? failure.message
          : "Unable to save the session",
      );
    } finally {
      setSaving(false);
    }
  }

  function upload(event: FormEvent<HTMLFormElement>, reference = false) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    void run(async () => {
      const dataset = await api<Dataset>(
        reference ? `${path}/reference-layers` : path,
        { method: "POST", body },
      );
      setDatasets((current) => [dataset, ...current]);
      form.reset();
      await show(dataset);
    });
  }

  function saveReference(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!referenceDataset || busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const id = referenceDataset.id;
    setReferenceError("");
    void run(async () => {
      try {
        const dataset = await api<Dataset>(`${path}/${id}/reference`, {
          ...post(fields),
          method: "PATCH",
        });
        setDatasets((items) =>
          items.map((item) => (item.id === id ? dataset : item)),
        );
        referenceDialog.current?.close();
      } catch (failure) {
        setReferenceError(
          failure instanceof Error
            ? failure.message
            : "Could not save reference layer details.",
        );
      }
    });
  }

  const referenceLayers = datasets.filter(
    (dataset) => dataset.reference_category,
  );
  const regularLayers = isAnalysis
    ? datasets
    : datasets.filter((dataset) => !dataset.reference_category);

  function renderLayers(entries: Dataset[]) {
    if (!entries.length) return null;
    return (
      <ul className="entries">
        {entries.map((dataset) => {
          const layer = layers.find((item) => item.id === dataset.id);
          return (
            <li key={dataset.id} className="account-bar reference-layer-entry">
              <label className="toggle">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={Boolean(layer)}
                  onChange={() => {
                    if (layer)
                      setLayers((current) =>
                        current.filter((item) => item.id !== dataset.id),
                      );
                    else void run(() => show(dataset));
                  }}
                />
                <span>
                  {dataset.name} · {dataset.feature_count}
                </span>
              </label>
              {layer && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setFocus({ ...layer })}
                >
                  Zoom to layer
                </button>
              )}
              {!isAnalysis && (
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    setReferenceError("");
                    setReferenceDataset(dataset);
                  }}
                >
                  {dataset.reference_category
                    ? "Edit reference details"
                    : "Mark as reference layer"}
                </button>
              )}
              {!isAnalysis && dataset.reference_category && (
                <ReferenceLayerDetails layer={dataset} />
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <>
      <div className="page-heading">
        <h1>{isAnalysis ? "Spatial analysis" : "Datasets"}</h1>
        <p>
          {isAnalysis
            ? "Check one dataset against another for intersections or proximity."
            : "Upload data, toggle map layers, and inspect features."}
        </p>
      </div>
      <div className="workspace-grid">
        <section className="panel workspace-controls">
          {!isAnalysis && (
            <>
              <h2>Import dataset</h2>
              <form onSubmit={upload}>
                <label>
                  Upload a CSV or GeoJSON file
                  <input
                    name="file"
                    type="file"
                    accept=".csv,.geojson"
                    required
                  />
                </label>
                <small>
                  Up to 1 MiB and 5,000 features. CSV needs longitude and
                  latitude columns.
                </small>
                <button disabled={busy} type="submit">
                  Upload dataset
                </button>
              </form>
            </>
          )}
          {isAnalysis && (
            <>
              <section
                className="session-controls"
                aria-label="Analysis sessions"
              >
                <div className="account-bar">
                  <h2>Sessions</h2>
                  <button
                    type="button"
                    className="secondary"
                    onClick={newSession}
                    disabled={busy}
                  >
                    New session
                  </button>
                </div>
                {sessions.length > 0 && (
                  <label>
                    Saved sessions
                    <select
                      value={opened?.id ?? ""}
                      disabled={busy}
                      onChange={(event) => openSession(event.target.value)}
                    >
                      <option value="" disabled>
                        Choose a saved session
                      </option>
                      {sessions.map((session) => (
                        <option key={session.id} value={session.id}>
                          {session.name} · {session.operation}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {result && (
                  <p className="session-label">
                    {opened ? opened.name : "Unsaved session"}
                  </p>
                )}
              </section>
              <SpatialAnalysis
                key={editorKey}
                datasets={datasets}
                busy={busy}
                result={result}
                onRun={analyze}
                initialSource={initialSource}
                onDownloadReport={downloadReport}
                onClear={newSession}
                onFocusFeature={focusFeature}
              />
              <dialog
                ref={leaveDialog}
                aria-labelledby="session-leave-title"
                onCancel={(event) => {
                  if (saving) event.preventDefault();
                }}
                onClose={() => {
                  pendingLeave.current = null;
                }}
              >
                <h2 id="session-leave-title">Save this analysis session?</h2>
                <p>
                  If you leave without saving, this session and its results will
                  be lost.
                </p>
                <form onSubmit={saveAndLeave}>
                  <label>
                    Session name
                    <input
                      name="name"
                      maxLength={100}
                      required
                      disabled={saving}
                    />
                  </label>
                  {saveError && <p role="alert">{saveError}</p>}
                  <div className="dialog-actions">
                    <button
                      type="button"
                      className="secondary"
                      disabled={saving}
                      onClick={() => leaveDialog.current?.close()}
                    >
                      Keep working
                    </button>
                    <button
                      type="button"
                      className="danger"
                      disabled={saving}
                      onClick={leaveSession}
                    >
                      Discard
                    </button>
                    <button type="submit" disabled={saving}>
                      {saving ? "Saving…" : "Save and continue"}
                    </button>
                  </div>
                </form>
              </dialog>
            </>
          )}
          {busy && <p role="status">{analysisProgress || "Working…"}</p>}
          {pendingJob && !busy && !result && (
            <button
              type="button"
              className="secondary"
              onClick={() => analyze(pendingJob)}
            >
              Check pending analysis
            </button>
          )}
          {error && <p role="alert">{error}</p>}
          {loadFailed && (
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => setLoadAttempt((attempt) => attempt + 1)}
            >
              Retry loading workspace
            </button>
          )}
          {!isAnalysis && !busy && !error && datasets.length === 0 && (
            <p>Upload a dataset to see its features on the map.</p>
          )}
          {!isAnalysis && (
            <section
              aria-labelledby="reference-library-heading"
              className="reference-library"
            >
              <h2 id="reference-library-heading">Reference layer library</h2>
              <details>
                <summary>Upload reference layer</summary>
                <form onSubmit={(event) => upload(event, true)}>
                  <label>
                    Reference layer file
                    <input
                      name="file"
                      type="file"
                      accept=".csv,.geojson"
                      required
                    />
                  </label>
                  <small>
                    Use GeoJSON for zone boundaries. CSV can supply reference
                    points.
                  </small>
                  <ReferenceLayerFields />
                  <button type="submit" disabled={busy}>
                    Save reference layer
                  </button>
                </form>
              </details>
              {referenceLayers.length
                ? renderLayers(referenceLayers)
                : !busy && (
                    <p className="reference-library-empty">
                      No reference layers saved yet.
                    </p>
                  )}
            </section>
          )}
          {regularLayers.length > 0 && <h2>Layers</h2>}
          {renderLayers(regularLayers)}
        </section>
        {!isAnalysis && (
          <dialog
            ref={referenceDialog}
            className="reference-dialog"
            aria-labelledby="reference-dialog-title"
            onClose={() => setReferenceDataset(null)}
            onCancel={(event) => {
              if (busy) event.preventDefault();
            }}
          >
            {referenceDataset && (
              <>
                <h2 id="reference-dialog-title">
                  {referenceDataset.reference_category
                    ? "Edit reference details"
                    : "Mark as reference layer"}
                </h2>
                <p>{referenceDataset.name}</p>
                <form key={referenceDataset.id} onSubmit={saveReference}>
                  <ReferenceLayerFields layer={referenceDataset} />
                  {referenceError && <p role="alert">{referenceError}</p>}
                  <div className="dialog-actions">
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy}
                      onClick={() => referenceDialog.current?.close()}
                    >
                      Cancel
                    </button>
                    <button type="submit" disabled={busy}>
                      Save reference layer
                    </button>
                  </div>
                </form>
              </>
            )}
          </dialog>
        )}
        <section
          ref={mapPanel}
          className={
            isAnalysis ? "panel map-panel analysis-map" : "panel map-panel"
          }
          aria-label="Dataset map"
        >
          <DatasetMap layers={layers} focus={focus} result={result} />
        </section>
      </div>
    </>
  );
}
