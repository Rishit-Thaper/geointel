"use client";

import { type FormEvent, useState } from "react";
import {
  ReferenceLayerDetails,
  type ReferenceLayerMetadata,
} from "./reference-layer";

export type AnalysisInput = {
  sourceDatasetId: string;
  targetDatasetId: string;
} & (
  | { operation: "intersection" }
  | { operation: "proximity"; distanceMeters: number }
);

export type AnalysisResult = AnalysisInput & {
  total: number;
  matchedFeatureIds: string[];
  matches: {
    sourceFeatureId: string;
    referenceFeatureIds: string[];
    hasMoreReferences: boolean;
  }[];
};

export type NamedAnalysisResult = AnalysisResult & {
  featureNames: ReadonlyMap<string, string>;
};

type FocusFeature = (datasetId: string, featureId: string) => void;

function MatchDetails({
  result,
  busy,
  onFocusFeature,
}: {
  result: NamedAnalysisResult;
  busy: boolean;
  onFocusFeature: FocusFeature;
}) {
  const [page, setPage] = useState(0);
  const pageSize = 10;
  const start = page * pageSize;
  const matches = result.matches.slice(start, start + pageSize);
  const name = (id: string) => result.featureNames.get(id) ?? "Unnamed feature";

  return (
    <section className="match-details" aria-label="Matching features">
      <h3>Matching features</h3>
      <ul>
        {matches.map((match) => (
          <li key={match.sourceFeatureId}>
            <strong>
              <button
                type="button"
                className="feature-link"
                disabled={busy}
                onClick={() =>
                  onFocusFeature(result.sourceDatasetId, match.sourceFeatureId)
                }
              >
                {name(match.sourceFeatureId)}
              </button>
            </strong>
            <span>
              {result.operation === "intersection"
                ? "Intersects"
                : "Within range of"}
            </span>
            <ul>
              {match.referenceFeatureIds.map((id) => (
                <li key={id}>
                  <button
                    type="button"
                    className="feature-link"
                    disabled={busy}
                    onClick={() => onFocusFeature(result.targetDatasetId, id)}
                  >
                    {name(id)}
                  </button>
                </li>
              ))}
              {match.hasMoreReferences && <li>Additional matches omitted</li>}
            </ul>
          </li>
        ))}
      </ul>
      {result.matches.length > pageSize && (
        <div className="match-pagination">
          <button
            type="button"
            className="secondary"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span>
            {start + 1}–{start + matches.length} of {result.matches.length}
          </span>
          <button
            type="button"
            className="secondary"
            disabled={start + matches.length >= result.matches.length}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}

export function SpatialAnalysis({
  datasets,
  busy,
  result,
  onRun,
  initialSource,
  onDownloadReport,
  onClear,
  onFocusFeature,
}: {
  datasets: ({ id: string; name: string } & ReferenceLayerMetadata)[];
  busy: boolean;
  result: NamedAnalysisResult | null;
  onRun: (input: AnalysisInput) => void;
  initialSource?: string;
  onDownloadReport: () => void;
  onClear: () => void;
  onFocusFeature: FocusFeature;
}) {
  const [operation, setOperation] =
    useState<AnalysisInput["operation"]>("intersection");
  const [selectedSource, setSource] = useState<string>();
  const source =
    selectedSource ??
    (datasets.some(({ id }) => id === initialSource)
      ? (initialSource ?? "")
      : "");
  const [target, setTarget] = useState("");
  const reference = datasets.find(
    ({ id }) => id === (result?.targetDatasetId ?? target),
  );
  const referenceLayers = datasets.filter((layer) => layer.reference_category);
  const otherDatasets = datasets.filter((layer) => !layer.reference_category);

  function targetOptions(entries: typeof datasets) {
    return entries.map(({ id, name }) => (
      <option key={id} value={id} disabled={id === source}>
        {name}
      </option>
    ));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!source || !target || source === target) return;
    const ids = { sourceDatasetId: source, targetDatasetId: target };
    onRun(
      operation === "proximity"
        ? { ...ids, operation, distanceMeters: Number(data.get("distance")) }
        : { ...ids, operation },
    );
  }

  return (
    <section className="analysis-panel">
      <h2>{result ? "Session results" : "Analysis setup"}</h2>
      {!result &&
        (datasets.length < 2 ? (
          <p>Upload two datasets to run a spatial check.</p>
        ) : (
          <form onSubmit={submit}>
            <label>
              Source dataset
              <select
                name="source"
                value={source}
                required
                disabled={busy}
                onChange={(event) => {
                  const next = event.target.value;
                  setSource(next);
                  if (next === target) setTarget("");
                }}
              >
                <option value="" disabled>
                  Choose the dataset to highlight
                </option>
                {datasets.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Reference dataset
              <select
                name="target"
                value={target}
                required
                disabled={busy || !source}
                onChange={(event) => {
                  setTarget(event.target.value);
                }}
              >
                <option value="" disabled>
                  Choose the dataset to check against
                </option>
                {referenceLayers.length > 0 && (
                  <optgroup label="Reference layer library">
                    {targetOptions(referenceLayers)}
                  </optgroup>
                )}
                {otherDatasets.length > 0 && (
                  <optgroup label="Other datasets">
                    {targetOptions(otherDatasets)}
                  </optgroup>
                )}
              </select>
            </label>
            {reference && <ReferenceLayerDetails layer={reference} />}
            <label>
              Operation
              <select
                value={operation}
                disabled={busy}
                onChange={(event) => {
                  setOperation(
                    event.target.value === "proximity"
                      ? "proximity"
                      : "intersection",
                  );
                }}
              >
                <option value="intersection">Intersection</option>
                <option value="proximity">Proximity</option>
              </select>
            </label>
            {operation === "proximity" && (
              <label>
                Distance in metres
                <input
                  name="distance"
                  type="number"
                  min="1"
                  max="1000000"
                  step="any"
                  defaultValue="1000"
                  required
                  disabled={busy}
                />
              </label>
            )}
            <button type="submit" disabled={busy || !source || !target}>
              Run analysis
            </button>
          </form>
        ))}
      {result && (
        <div className="analysis-result">
          <p role="status">
            <strong>
              {result.matchedFeatureIds.length} of {result.total} source
              features matched.
            </strong>{" "}
            {
              datasets.find((dataset) => dataset.id === result.sourceDatasetId)
                ?.name
            }{" "}
            {result.operation === "intersection"
              ? "checked for intersection with"
              : `checked within ${result.distanceMeters.toLocaleString()} m of`}{" "}
            {
              datasets.find((dataset) => dataset.id === result.targetDatasetId)
                ?.name
            }
            .
            {result.matchedFeatureIds.length > 0 &&
              " Matches are highlighted in yellow on the source layer."}
          </p>
          {reference && <ReferenceLayerDetails layer={reference} />}
          {result.matches.length > 0 && (
            <MatchDetails
              result={result}
              busy={busy}
              onFocusFeature={onFocusFeature}
            />
          )}
          <div className="scenario-actions">
            <button
              className="secondary"
              type="button"
              disabled={busy}
              onClick={onDownloadReport}
            >
              Download report (CSV)
            </button>
            <button
              className="secondary"
              type="button"
              onClick={onClear}
              disabled={busy}
            >
              Close session
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
