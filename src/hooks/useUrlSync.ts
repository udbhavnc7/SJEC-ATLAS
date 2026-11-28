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
      const next = { ...state, ...partial };
      const qs = serializeExploreUrl(next);
      setSearchParams(qs ? new URLSearchParams(qs.slice(1)) : {}, { replace: true });
    },
    [state, setSearchParams]
  );

  const toggleCategory = useCallback(
    (cat: PlaceCategory) => {
      const cats = state.categories.includes(cat)
        ? state.categories.filter((c) => c !== cat)
        : [...state.categories, cat];
      updateState({ categories: cats });
    },
    [state.categories, updateState]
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
