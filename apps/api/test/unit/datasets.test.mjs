import assert from "node:assert/strict";
import test from "node:test";
import { parseDataset } from "../../dist/datasets/parse-dataset.js";
import { pointCsv } from "../../dist/scenarios/export-dataset.js";

test("CSV keeps quoted fields and treats coordinates as longitude then latitude", () => {
  const csv = Buffer.from(
    '\uFEFFName,Longitude,Latitude\r\n"Solar, North",76.775,30.748\r\n',
  );
  assert.deepEqual(parseDataset(csv, "csv"), [
    {
      geometry: { type: "Point", coordinates: [76.775, 30.748] },
      properties: { Name: "Solar, North" },
    },
  ]);
});

test("blank and out-of-range CSV coordinates are rejected", () => {
  for (const row of ["76, ", "181,30", "76,91"]) {
    assert.throws(
      () => parseDataset(Buffer.from(`longitude,latitude\n${row}`), "csv"),
      /CSV record 2/,
    );
  }
});

test("GeoJSON rejects open polygon rings before writing to the database", () => {
  const geojson = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1],
            ],
          ],
        },
      },
    ],
  };
  assert.throws(
    () => parseDataset(Buffer.from(JSON.stringify(geojson)), "geojson"),
    /rings must be closed/,
  );
});

test("scenario CSV uses proposed coordinates and keeps punctuation and formula-like text intact", () => {
  const geometry = { type: "Point", coordinates: [-10, 20] };
  const output = pointCsv([
    {
      type: "Feature",
      id: "1",
      geometry,
      properties: { name: 'Plot, "West"', note: "=pending" },
    },
    { type: "Feature", id: "2", geometry, properties: {} },
  ]);
  assert.equal(
    output,
    `"longitude","latitude","name","note"\r\n-10,20,"Plot, ""West""","'=pending"\r\n-10,20,,\r\n`,
  );
});
