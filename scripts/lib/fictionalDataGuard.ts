const FICTIONAL_TRUE_MARKER = /["']?fictional["']?\s*:\s*true(?![-\w])/g;

export function findFictionalTrueMarkers(contents: string): number[] {
  const lines: number[] = [];
  for (const match of contents.matchAll(FICTIONAL_TRUE_MARKER)) {
    const prefix = contents.slice(0, match.index ?? 0);
    lines.push(prefix.split('\n').length);
  }
  return lines;
}
