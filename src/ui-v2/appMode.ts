import { parseExploreUrl, parseNavigationUrl } from '@/engines/mapping/urlState';

export type AppMode =
  | { type: 'explore' }
  | { type: 'searchResults'; query?: string }
  | { type: 'directory' }
  | { type: 'saved' }
  | { type: 'settings' }
  | { type: 'placeSelected'; placeId: string }
  | { type: 'routePreview'; fromNodeId?: string; toNodeId: string }
  | { type: 'navigating'; routeId: string }
  | { type: 'walkCompanion'; routeId?: string }
  | { type: 'buildingView'; buildingId: string; floorId?: string }
  | {
      type: 'locationConfirm';
      resume: { type: 'routePreview'; fromNodeId?: string; toNodeId: string } | { type: 'navigating'; routeId: string };
    }
  | { type: 'arrived'; routeId?: string };

export type AppModeAction =
  | { type: 'urlSync'; mode: AppMode }
  | { type: 'search'; query: string }
  | { type: 'selectPlace'; placeId: string }
  | { type: 'openBuilding'; buildingId: string; floorId?: string }
  | { type: 'previewRoute'; fromNodeId?: string; toNodeId: string }
  | { type: 'startNavigation'; routeId: string }
  | { type: 'startWalk' }
  | { type: 'requestLocationConfirmation' }
  | { type: 'confirmLocation'; confirmed: boolean }
  | { type: 'arrive' }
  | { type: 'back' };

const isNavigationMode = (mode: AppMode): mode is Extract<AppMode, { type: 'routePreview' | 'navigating' }> =>
  mode.type === 'routePreview' || mode.type === 'navigating';

export function appModeReducer(mode: AppMode, action: AppModeAction): AppMode {
  switch (action.type) {
    case 'urlSync':
      return action.mode;
    case 'search':
      if (mode.type === 'walkCompanion' || mode.type === 'navigating' || mode.type === 'locationConfirm') return mode;
      return { type: 'searchResults', query: action.query.trim() || undefined };
    case 'selectPlace':
      if (mode.type === 'navigating' || mode.type === 'walkCompanion' || mode.type === 'locationConfirm') return mode;
      return { type: 'placeSelected', placeId: action.placeId };
    case 'openBuilding':
      if (mode.type === 'navigating' || mode.type === 'walkCompanion' || mode.type === 'locationConfirm') return mode;
      return { type: 'buildingView', buildingId: action.buildingId, floorId: action.floorId };
    case 'previewRoute':
      if (mode.type === 'navigating' || mode.type === 'walkCompanion' || mode.type === 'locationConfirm') return mode;
      return { type: 'routePreview', fromNodeId: action.fromNodeId, toNodeId: action.toNodeId };
    case 'startNavigation':
      return mode.type === 'routePreview' ? { type: 'navigating', routeId: action.routeId } : mode;
    case 'startWalk':
      return mode.type === 'routePreview' || mode.type === 'navigating'
        ? { type: 'walkCompanion', routeId: mode.type === 'navigating' ? mode.routeId : undefined }
        : mode;
    case 'requestLocationConfirmation':
      if (isNavigationMode(mode)) return { type: 'locationConfirm', resume: mode };
      if (mode.type === 'walkCompanion' && mode.routeId) {
        return { type: 'locationConfirm', resume: { type: 'navigating', routeId: mode.routeId } };
      }
      return mode;
    case 'confirmLocation':
      return mode.type === 'locationConfirm'
        ? action.confirmed ? mode.resume : { type: 'explore' }
        : mode;
    case 'arrive':
      return mode.type === 'navigating' || mode.type === 'walkCompanion'
        ? { type: 'arrived', routeId: mode.type === 'navigating' ? mode.routeId : mode.routeId }
        : mode;
    case 'back':
      if (mode.type === 'locationConfirm') return mode.resume;
      if (mode.type === 'routePreview' || mode.type === 'placeSelected' || mode.type === 'buildingView' || mode.type === 'searchResults' || mode.type === 'arrived') {
        return { type: 'explore' };
      }
      return mode;
  }
}

/** Maps existing URLs onto UI modes without rewriting or normalizing their query strings. */
export function appModeFromUrl(pathname: string, search: string): AppMode {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  if (cleanPath === '/search') return { type: 'searchResults', query: params.get('q') ?? undefined };
  if (cleanPath === '/directory') return { type: 'directory' };
  if (cleanPath === '/saved') return { type: 'saved' };
  if (cleanPath === '/settings') return { type: 'settings' };
  if (cleanPath === '/walk') return { type: 'walkCompanion' };

  const placeMatch = cleanPath.match(/^\/place\/([^/]+)$/);
  if (placeMatch) return { type: 'placeSelected', placeId: decodeURIComponent(placeMatch[1]) };

  const buildingMatch = cleanPath.match(/^\/building\/([^/]+)$/);
  if (buildingMatch) {
    return {
      type: 'buildingView',
      buildingId: decodeURIComponent(buildingMatch[1]),
      floorId: params.get('floor') ?? undefined,
    };
  }

  const navigation = cleanPath === '/navigate' ? parseNavigationUrl(search) : undefined;
  const explore = cleanPath === '/' ? parseExploreUrl(search) : undefined;
  const toNodeId = navigation?.toNodeId ?? explore?.routeToNodeId;
  const directionsOpen = cleanPath === '/navigate' || explore?.directionsOpen;
  if (directionsOpen && toNodeId) {
    return {
      type: 'routePreview',
      fromNodeId: navigation?.fromNodeId ?? explore?.routeFromNodeId,
      toNodeId,
    };
  }

  return { type: 'explore' };
}
