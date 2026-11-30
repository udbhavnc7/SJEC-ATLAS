const FICTIONAL_TRUE_MARKER = /["']?fictional["']?\s*:\s*true(?![-\w])/g;
const LAYOUT_FIXTURE_MARKERS = ['fx-admin-main-entrance', 'fx-admin-sanjosh-entrance', 'fictional_admin_to_sanjosh'];

export function findFictionalTrueMarkers(contents: string): number[] {
  const lines: number[] = [];
  for (const match of contents.matchAll(FICTIONAL_TRUE_MARKER)) {
    const prefix = contents.slice(0, match.index ?? 0);
    lines.push(prefix.split('\n').length);
  }
  return lines;
}

export function findLayoutFixtureMarkers(contents: string): string[] {
  return LAYOUT_FIXTURE_MARKERS.filter((marker) => contents.includes(marker));
}
