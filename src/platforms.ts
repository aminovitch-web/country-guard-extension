export type Platform = 'ometv' | 'chatroulette';
export type State = 'Active' | 'Disabled' | 'Waiting' | 'Unknown' | 'Unsupported' | 'Unavailable' | 'Error';

export function detectPlatform(url?: string): Platform | null {
  if (!url) return null;
  try {
    const {protocol, hostname, port, pathname} = new URL(url);
    if (protocol !== 'https:' || port) return null;
    if (hostname === 'ome.tv' || hostname === 'www.ome.tv') return 'ometv';
    if (hostname === 'chatroulette.com' && /^\/app(?:\/|$)/.test(pathname)) return 'chatroulette';
  } catch { /* A restricted tab may have no usable URL. */ }
  return null;
}

// A tab match identifies the page only. No session data or actions are available.
export const chatCapabilities = {
  country: ['Unavailable', 'No authorized partner country feed. Lists stay local.'],
  language: ['Unavailable', 'No verified partner languages. Country does not imply language.'],
  gender: ['Unsupported', 'No authorized self-declared gender. No camera estimation.'],
} as const satisfies Record<string, readonly [State, string]>;
