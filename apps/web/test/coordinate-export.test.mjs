import assert from "node:assert/strict";
import test from "node:test";
import {
  allCoordinatesFile,
  coordinateFile,
  polygonAreaSquareMetres,
  shapeError,
} from "../app/enterprises/[id]/coordinates/geometry-export.ts";

test("bulk export groups duplicate names by stable site code and preserves mixed KML geometries", () => {
  const sites = [
    {
      site_code: "SITE-0001",
      name: "=Field & Co",
      description: 'North, "gate"\nSecond line',
      industry: "Energy",
      shape: "point",
      vertices: [[0, 1]],
    },
    {
      site_code: "SITE-0002",
      name: "=Field & Co",
      description: "+west",
      industry: "Other",
      shape: "line",
      vertices: [
        [2, 3],
        [3, 4],
      ],
    },
    {
      site_code: "SITE-0003",
      name: "Field",
      industry: "Agriculture",
      shape: "area",
      vertices: [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
    },
  ];
  const csv = allCoordinatesFile(sites, "csv");
  assert.equal(
    csv,
    [
      "site name,site code,lat,long,description",
      `"'=Field & Co","SITE-0001",1,0,"North, ""gate""\nSecond line"`,
      `"'=Field & Co","SITE-0002",3,2,"'+west"`,
      `"'=Field & Co","SITE-0002",4,3,"'+west"`,
      '"Field","SITE-0003",0,0,""',
      '"Field","SITE-0003",0,1,""',
      '"Field","SITE-0003",1,0,""',
      "",
    ].join("\r\n"),
  );
  const kml = allCoordinatesFile(sites, "kml");
  assert.equal(kml.match(/<Placemark>/g)?.length, 3);
  assert.match(kml, /<Document><name>Saved locations<\/name>/);
  assert.match(kml, /<name>=Field &amp; Co<\/name>/);
  assert.match(kml, /<Point><coordinates>0,1<\/coordinates><\/Point>/);
  assert.match(
    kml,
    /<LineString><coordinates>2,3 3,4<\/coordinates><\/LineString>/,
  );
  assert.match(
    kml,
    /<LinearRing><coordinates>0,0 1,0 0,1 0,0<\/coordinates><\/LinearRing>/,
  );
});

test("polygon coverage uses latitude, returns square metres, and ignores winding", () => {
  const square = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  const area = polygonAreaSquareMetres(square);
  assert(Math.abs(area / 1_000_000 - 12_363.72) < 0.01);
  assert.equal(area, polygonAreaSquareMetres([...square].reverse()));
  const north = polygonAreaSquareMetres(
    square.map(([longitude, latitude]) => [longitude, latitude + 60]),
  );
  assert(north / area > 0.49 && north / area < 0.5);
});

test("point and line KML use longitude, latitude order", () => {
  const draft = {
    site_code: "SITE-0004",
    name: "North & West",
    industry: "Energy",
    vertices: [[76, 30]],
  };
  const point = coordinateFile({ ...draft, shape: "point" }, "kml");
  assert.match(point, /<name>North &amp; West<\/name>/);
  assert.match(point, /<Point><coordinates>76,30<\/coordinates><\/Point>/);
  assert.match(
    coordinateFile(
      {
        ...draft,
        shape: "line",
        vertices: [
          [76, 30],
          [77, 30],
        ],
      },
      "kml",
    ),
    /<LineString><coordinates>76,30 77,30<\/coordinates><\/LineString>/,
  );
});

test("KML closes an area ring while CSV keeps one row per entered vertex", () => {
  const draft = {
    site_code: "SITE-0005",
    name: "Field",
    industry: "Agriculture",
    shape: "area",
    vertices: [
      [0, 0],
      [0, 1],
      [1, 0],
    ],
  };
  assert.match(
    coordinateFile(draft, "kml"),
    /<LinearRing><coordinates>0,0 1,0 0,1 0,0<\/coordinates>/,
  );
  assert.equal(
    coordinateFile(draft, "csv"),
    [
      "site name,site code,lat,long,description",
      '"Field","SITE-0005",0,0,""',
      '"Field","SITE-0005",1,0,""',
      '"Field","SITE-0005",0,1,""',
      "",
    ].join("\r\n"),
  );
});

test("export rejects duplicate, crossing, and invalid vertices", () => {
  assert.match(
    shapeError("line", [
      [10, 20],
      [10, 20],
    ]),
    /different location/,
  );
  assert.match(
    shapeError("area", [
      [0, 0],
      [1, 1],
      [0, 1],
      [1, 0],
    ]),
    /crosses itself/,
  );
  assert.match(shapeError("point", [[0, 91]]), /valid longitude and latitude/);
  assert.match(
    shapeError("area", [
      [0, 0],
      [1, 0],
      [2, 0],
    ]),
    /straight line/,
  );
});
