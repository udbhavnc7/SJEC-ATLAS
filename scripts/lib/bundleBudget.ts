export interface BundleMetrics {
  entryJsGzipBytes: number;
  searchJsGzipBytes: number;
  mapLibreJsGzipBytes: number;
  threeJsGzipBytes: number;
  allJsGzipBytes: number;
  allJsRawBytes: number;
  allCssGzipBytes: number;
}

export type BundleBudgets = BundleMetrics;

export function findBundleBudgetViolations(metrics: BundleMetrics, budgets: BundleBudgets): string[] {
  return (Object.keys(budgets) as Array<keyof BundleMetrics>)
    .filter((metric) => metrics[metric] > budgets[metric])
    .map((metric) => `${metric}: ${metrics[metric]} exceeds ${budgets[metric]} bytes`);
}
