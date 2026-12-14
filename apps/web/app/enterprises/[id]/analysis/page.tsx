import { DatasetWorkspace } from "../../../datasets/dataset-workspace";

export default async function AnalysisPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ source?: string | string[] }>;
}) {
  const [{ id }, { source }] = await Promise.all([params, searchParams]);
  return (
    <DatasetWorkspace
      key={JSON.stringify([id, source])}
      enterpriseId={id}
      mode="analysis"
      initialSource={typeof source === "string" ? source : undefined}
    />
  );
}
