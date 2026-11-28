import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { PlaceCategory } from '@/types/atlas';
import { parseExploreUrl, serializeExploreUrl, type ExploreUrlState } from '@/engines/mapping/urlState';

export function useUrlSync() {
  const [searchParams, setSearchParams] = useSearchParams();

  const state = useMemo<ExploreUrlState>(
    () => parseExploreUrl(searchParams.toString()),
    [searchParams]
  );

  const updateState = useCallback(
    (partial: Partial<ExploreUrlState>) => {
      setSearchParams(
        (prev) => {
          const current = parseExploreUrl(prev.toString());
          const next = { ...current, ...partial };
          const qs = serializeExploreUrl(next);
          return qs ? new URLSearchParams(qs.slice(1)) : new URLSearchParams();
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const toggleCategory = useCallback(
    (cat: PlaceCategory) => {
      setSearchParams(
        (prev) => {
          const current = parseExploreUrl(prev.toString());
          const cats = current.categories.includes(cat)
            ? current.categories.filter((c) => c !== cat)
            : [...current.categories, cat];
          const qs = serializeExploreUrl({ ...current, categories: cats });
          return qs ? new URLSearchParams(qs.slice(1)) : new URLSearchParams();
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const clearCategories = useCallback(() => {
    updateState({ categories: [] });
  }, [updateState]);

  const selectPlace = useCallback(
    (placeId: string | undefined) => updateState({ placeId, buildingId: undefined }),
    [updateState]
  );

  const selectBuilding = useCallback(
    (buildingId: string | undefined) => updateState({ buildingId, placeId: undefined }),
    [updateState]
  );

  const setStartNodeId = useCallback(
    (startNodeId: string | undefined) => updateState({ startNodeId }),
    [updateState]
  );

  return {
    state,
    updateState,
    toggleCategory,
    clearCategories,
    selectPlace,
    selectBuilding,
    setStartNodeId,
  };
}
