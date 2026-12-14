import { BadRequestException } from "@nestjs/common";
import type { SpatialCheck } from "./analysis.service";

export function parseSpatialCheck(
  operation: string,
  body: unknown,
): SpatialCheck {
  if (operation === "intersection") return { operation };
  if (operation !== "proximity")
    throw new BadRequestException("Unsupported analysis operation");
  const distanceMeters = (body as { distanceMeters?: unknown }).distanceMeters;
  if (
    typeof distanceMeters !== "number" ||
    !Number.isFinite(distanceMeters) ||
    distanceMeters < 1 ||
    distanceMeters > 1_000_000
  ) {
    throw new BadRequestException(
      "Distance must be between 1 and 1,000,000 metres",
    );
  }
  return { operation, distanceMeters };
}
