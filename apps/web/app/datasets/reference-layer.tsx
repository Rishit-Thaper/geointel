export const referenceCategories = {
  flood: "Flood zones",
  airport: "Airport zones",
  restricted: "Restricted areas",
};

export interface ReferenceLayerMetadata {
  reference_category: keyof typeof referenceCategories | null;
  data_source: string | null;
  data_updated_on: string | null;
}

export function ReferenceLayerFields({
  layer,
}: {
  layer?: ReferenceLayerMetadata;
}) {
  return (
    <>
      <label>
        Category
        <select
          name="category"
          required
          defaultValue={layer?.reference_category ?? ""}
        >
          <option value="" disabled>
            Choose a category
          </option>
          {Object.entries(referenceCategories).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Data source
        <input
          name="dataSource"
          required
          maxLength={500}
          placeholder="Publisher name or source URL"
          defaultValue={layer?.data_source ?? ""}
        />
      </label>
      <label>
        Last updated
        <input
          name="dataUpdatedOn"
          type="date"
          required
          defaultValue={layer?.data_updated_on ?? ""}
        />
      </label>
      <small>Use the date the publisher last updated the data.</small>
    </>
  );
}

export function ReferenceLayerDetails({
  layer,
}: {
  layer: ReferenceLayerMetadata;
}) {
  const { reference_category, data_source, data_updated_on } = layer;
  if (!reference_category || !data_updated_on) return null;
  return (
    <dl className="reference-layer-details">
      <div>
        <dt>Category</dt>
        <dd>{referenceCategories[reference_category]}</dd>
      </div>
      <div>
        <dt>Data source</dt>
        <dd>{data_source}</dd>
      </div>
      <div>
        <dt>Last updated</dt>
        <dd>
          <time dateTime={data_updated_on}>{data_updated_on}</time>
        </dd>
      </div>
    </dl>
  );
}
