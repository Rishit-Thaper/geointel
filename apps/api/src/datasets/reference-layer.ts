import { BadRequestException } from "@nestjs/common";
import { field } from "../validation";

const categories = ["flood", "airport", "restricted"] as const;
type ReferenceCategory = (typeof categories)[number];

export interface ReferenceLayerMetadata {
  category: ReferenceCategory;
  source: string;
  updatedOn: string;
}

export function referenceMetadata(body: unknown): ReferenceLayerMetadata {
  const requestedCategory = field(body, "category", 1, 20);
  const category = categories.find((item) => item === requestedCategory);
  if (!category)
    throw new BadRequestException("Choose a reference layer category");
  const source = field(body, "dataSource", 1, 500);
  if (source.includes("\0"))
    throw new BadRequestException("Invalid data source");
  const updatedOn = field(body, "dataUpdatedOn", 10, 10);
  const date = new Date(`${updatedOn}T00:00:00Z`);
  if (
    !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(updatedOn) ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== updatedOn
  )
    throw new BadRequestException(
      "Enter a valid date for when the source data was last updated",
    );
  return { category, source, updatedOn };
}
