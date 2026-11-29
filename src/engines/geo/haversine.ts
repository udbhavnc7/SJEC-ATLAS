/**
 * Pure geographic helpers shared by the routing and positioning engines.
 * No DOM / React dependencies.
 */
export interface LatLngLike {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_METERS = 6_371_000;

export function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function toDegrees(radians: number): number {
  return (radians * 180) / Math.PI;
}

export function haversineMeters(a: LatLngLike, b: LatLngLike): number {
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const dLat = lat2 - lat1;
  const dLng = toRadians(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Initial bearing from `a` to `b` in degrees clockwise from true north.
 * Used for honest heading arrows (never for claiming indoor precision).
 */
export function initialBearingDegrees(a: LatLngLike, b: LatLngLike): number {
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const dLng = toRadians(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

/** Shortest signed difference between two bearings, in degrees (-180..180). */
export function bearingDeltaDegrees(from: number, to: number): number {
  return ((to - from + 540) % 360) - 180;
}
