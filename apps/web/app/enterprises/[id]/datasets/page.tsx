import { DatasetWorkspace } from "../../../datasets/dataset-workspace";

export default async function DatasetsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <DatasetWorkspace key={id} enterpriseId={id} mode="datasets" />;
}
