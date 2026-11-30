export interface QrBaseUrlCheck {
  normalizedUrl?: string;
  error?: string;
  warning?: string;
}

export function checkQrBaseUrl(value: string | undefined): QrBaseUrlCheck {
  const baseUrl = value?.trim();
  if (!baseUrl) return { error: 'Set QR_BASE_URL to the stable deployed app URL before generating printable codes.' };
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    return { error: 'QR_BASE_URL must be a complete HTTPS URL.' };
  }
  if (parsed.protocol !== 'https:') return { error: 'QR_BASE_URL must use HTTPS.' };
  const hostIsGithubPages = parsed.hostname === 'github.io' || parsed.hostname.endsWith('.github.io');
  return {
    normalizedUrl: parsed.toString(),
    ...(hostIsGithubPages
      ? { warning: 'QR_BASE_URL uses a GitHub Pages domain. Prefer the stable campus-owned domain before printing codes.' }
      : {}),
  };
}
