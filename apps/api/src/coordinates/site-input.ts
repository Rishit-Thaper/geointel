import { BadRequestException } from "@nestjs/common";
import { field, uuid } from "../validation";

export function siteInput(body: unknown) {
  const id = uuid(field(body, "id", 36, 36)).toLowerCase();
  const name = field(body, "name", 1, 100);
  const description = field(body, "description", 0, 10000);
  const industry = field(body, "industry", 1, 100);
  const shape = field(body, "shape", 1, 12);
  const { vertices, revision } = body as {
    vertices?: unknown;
    revision?: unknown;
  };
  if (
    revision !== undefined &&
    (!Number.isSafeInteger(revision) ||
      Number(revision) < 1 ||
      Number(revision) >= 2_147_483_647)
  )
    throw new BadRequestException("Invalid site revision");
  const minimum = shape === "point" ? 1 : shape === "line" ? 2 : 3;
  if (
    !["point", "line", "area"].includes(shape) ||
    !Array.isArray(vertices) ||
    vertices.length < minimum ||
    vertices.length > 500 ||
    (shape === "point" && vertices.length !== 1) ||
    vertices.some(
      (point) =>
        !Array.isArray(point) ||
        point.length !== 2 ||
        point.some(
          (value) => typeof value !== "number" || !Number.isFinite(value),
        ) ||
        Math.abs(point[0]) > 180 ||
        Math.abs(point[1]) > 90,
    ) ||
    new Set(vertices.map((point) => point.join(","))).size !== vertices.length
  )
    throw new BadRequestException("Invalid site coordinates");
  if (
    vertices.some((point, index) => {
      const next =
        vertices[index + 1] ?? (shape === "area" ? vertices[0] : null);
      return next && Math.abs(point[0] - next[0]) > 180;
    })
  )
    throw new BadRequestException(
      "Keep the shape on one side of the antimeridian",
    );
  const geometry =
    shape === "point"
      ? { type: "Point", coordinates: vertices[0] }
      : shape === "line"
        ? { type: "LineString", coordinates: vertices }
        : { type: "Polygon", coordinates: [[...vertices, vertices[0]]] };
  return {
    id,
    name,
    description,
    industry,
    geometry,
    revision: revision as number | undefined,
  };
}

export function siteIds(body: unknown) {
  const ids = (body as { siteIds?: unknown } | null)?.siteIds;
  if (
    !Array.isArray(ids) ||
    ids.length < 1 ||
    ids.length > 5000 ||
    ids.some((id) => typeof id !== "string")
  ) {
    throw new BadRequestException("Select between 1 and 5,000 saved sites");
  }
  return [...new Set(ids.map((id: string) => uuid(id).toLowerCase()))];
}
