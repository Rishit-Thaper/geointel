export type Coordinate = [longitude: number, latitude: number];
export type Shape = "point" | "line" | "area";

export const maxVertices = 500;

export function validCoordinate([longitude, latitude]: Coordinate) {
  return (
    Number.isFinite(longitude) &&
    Number.isFinite(latitude) &&
    Math.abs(longitude) <= 180 &&
    Math.abs(latitude) <= 90
  );
}

function cross(a: Coordinate, b: Coordinate, c: Coordinate) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function doubleArea(vertices: Coordinate[]) {
  const [origin] = vertices;
  return vertices.reduce(
    (sum, point, index) =>
      sum + cross(origin, point, vertices[(index + 1) % vertices.length]),
    0,
  );
}

// Integrate the boundary on a sphere using the mean Earth radius.
// The caller supplies a valid polygon ring without a repeated closing point.
export function polygonAreaSquareMetres(vertices: Coordinate[]): number {
  const radians = Math.PI / 180;
  const earthRadius = 6_371_008.8;
  const originSine = Math.sin(vertices[0][1] * radians);
  const area = vertices.reduce((sum, [longitude, latitude], index) => {
    const [nextLongitude, nextLatitude] =
      vertices[(index + 1) % vertices.length];
    const meanSine =
      (Math.sin(latitude * radians) -
        originSine +
        (Math.sin(nextLatitude * radians) - originSine)) /
      2;
    return sum + (nextLongitude - longitude) * radians * meanSine;
  }, 0);
  return Math.abs(area) * earthRadius ** 2;
}

function onSegment(a: Coordinate, b: Coordinate, p: Coordinate) {
  return (
    p[0] >= Math.min(a[0], b[0]) &&
    p[0] <= Math.max(a[0], b[0]) &&
    p[1] >= Math.min(a[1], b[1]) &&
    p[1] <= Math.max(a[1], b[1])
  );
}

function intersects(
  a: Coordinate,
  b: Coordinate,
  c: Coordinate,
  d: Coordinate,
) {
  const [abC, abD, cdA, cdB] = [
    cross(a, b, c),
    cross(a, b, d),
    cross(c, d, a),
    cross(c, d, b),
  ];
  return (
    (abC * abD < 0 && cdA * cdB < 0) ||
    (abC === 0 && onSegment(a, b, c)) ||
    (abD === 0 && onSegment(a, b, d)) ||
    (cdA === 0 && onSegment(c, d, a)) ||
    (cdB === 0 && onSegment(c, d, b))
  );
}

export function shapeError(
  shape: Shape,
  vertices: Coordinate[],
): string | null {
  if (vertices.some((point) => !validCoordinate(point)))
    return "Enter valid longitude and latitude values.";
  if (vertices.length > maxVertices)
    return `Use at most ${maxVertices} vertices.`;
  if (shape === "point") return vertices.length === 1 ? null : "Add one point.";
  const minimum = shape === "line" ? 2 : 3;
  if (vertices.length < minimum) return `Add at least ${minimum} vertices.`;
  if (
    new Set(vertices.map((point) => point.join(","))).size !== vertices.length
  ) {
    return "Each vertex needs a different location.";
  }
  const edgeCount = vertices.length - (shape === "line" ? 1 : 0);
  for (let i = 0; i < edgeCount; i += 1) {
    if (
      Math.abs(vertices[i][0] - vertices[(i + 1) % vertices.length][0]) > 180
    ) {
      return "Keep the entire shape on one side of the antimeridian.";
    }
  }
  if (shape === "line") return null;
  for (let i = 0; i < vertices.length; i += 1) {
    for (let j = i + 2; j < vertices.length; j += 1) {
      if (i === 0 && j === vertices.length - 1) continue;
      if (
        intersects(
          vertices[i],
          vertices[i + 1],
          vertices[j],
          vertices[(j + 1) % vertices.length],
        )
      ) {
        return "The area boundary crosses itself. Move or remove a vertex.";
      }
    }
  }
  return doubleArea(vertices) === 0
    ? "The area needs vertices that do not all lie on a straight line."
    : null;
}

export interface CoordinateDraft {
  site_code?: string;
  name: string;
  description?: string;
  industry: string;
  shape: Shape;
  vertices: Coordinate[];
}

function xml(text: string) {
  const clean = [...text]
    .filter((character) => {
      const code = character.codePointAt(0) ?? 0;
      return (
        code === 9 ||
        code === 10 ||
        code === 13 ||
        (code >= 32 && code <= 0xd7ff) ||
        (code >= 0xe000 && code <= 0xfffd) ||
        code >= 0x10000
      );
    })
    .join("");
  return clean
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function csvText(text: string) {
  const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

const csvHeader = "site name,site code,lat,long,description";
const kmlHeader =
  '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">';

function validateDraft(draft: CoordinateDraft) {
  const error = shapeError(draft.shape, draft.vertices);
  if (error) throw new Error(error);
}

function csvRows({
  site_code,
  name,
  description = "",
  vertices,
}: CoordinateDraft) {
  if (!site_code) throw new Error("Save the site before downloading CSV.");
  return vertices.map(([longitude, latitude]) =>
    [
      csvText(name),
      csvText(site_code),
      latitude,
      longitude,
      csvText(description),
    ].join(","),
  );
}

function kmlPlacemark(draft: CoordinateDraft) {
  const { name, description, industry, shape, vertices } = draft;
  const tuple = (point: Coordinate) => point.join(",");
  const coordinates = vertices.map(tuple).join(" ");
  let geometry: string;
  if (shape === "point")
    geometry = `<Point><coordinates>${coordinates}</coordinates></Point>`;
  else if (shape === "line")
    geometry = `<LineString><coordinates>${coordinates}</coordinates></LineString>`;
  else {
    const ring =
      doubleArea(vertices) > 0
        ? vertices
        : [vertices[0], ...vertices.slice(1).reverse()];
    const closed = [...ring, ring[0]].map(tuple).join(" ");
    geometry = `<Polygon><outerBoundaryIs><LinearRing><coordinates>${closed}</coordinates></LinearRing></outerBoundaryIs></Polygon>`;
  }
  const descriptionData = description
    ? `<Data name="description"><value>${xml(description)}</value></Data>`
    : "";
  return `<Placemark><name>${xml(name)}</name><ExtendedData><Data name="industry"><value>${xml(industry)}</value></Data>${descriptionData}</ExtendedData>${geometry}</Placemark>`;
}

export function coordinateFile(draft: CoordinateDraft, format: "csv" | "kml") {
  validateDraft(draft);
  return format === "csv"
    ? [csvHeader, ...csvRows(draft), ""].join("\r\n")
    : `${kmlHeader}${kmlPlacemark(draft)}</kml>\n`;
}

export function allCoordinatesFile(
  sites: CoordinateDraft[],
  format: "csv" | "kml",
) {
  if (!sites.length) throw new Error("Save a location before downloading.");
  sites.forEach(validateDraft);
  if (format === "csv") {
    return [csvHeader, ...sites.flatMap(csvRows), ""].join("\r\n");
  }
  return `${kmlHeader}<Document><name>Saved locations</name>\n${sites.map(kmlPlacemark).join("\n")}\n</Document></kml>\n`;
}
