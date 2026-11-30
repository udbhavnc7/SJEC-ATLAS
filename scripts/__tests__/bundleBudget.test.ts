import { findBundleBudgetViolations, type BundleMetrics } from '../lib/bundleBudget';
import { describe, expect, it } from 'vitest';

const withinBudget: BundleMetrics = {
  entryJsGzipBytes: 10,
  searchJsGzipBytes: 10,
  mapLibreJsGzipBytes: 10,
  threeJsGzipBytes: 10,
  allJsGzipBytes: 10,
  allJsRawBytes: 10,
  allCssGzipBytes: 10,
};

describe('bundle budget', () => {
  it('passes when all measured chunks are within their limits', () => {
    expect(findBundleBudgetViolations(withinBudget, withinBudget)).toEqual([]);
  });

  it('fails each over-budget metric with a CI-readable explanation', () => {
    const metrics = { ...withinBudget, entryJsGzipBytes: 11, allJsRawBytes: 12 };
    expect(findBundleBudgetViolations(metrics, withinBudget)).toEqual([
      'entryJsGzipBytes: 11 exceeds 10 bytes',
      'allJsRawBytes: 12 exceeds 10 bytes',
    ]);
  });
});
