import { countryFromFlagAsset, countryFromLabel } from './countries';
import type { CountryResult } from './types';
import { inspectOmeControl } from './ome-adapter';

const REMOTE_HINT = /\b(remote|partner|stranger|peer|incoming|interlocutor|opponent)\b/i;
const LOCAL_HINT = /\b(local|self|own|preview|my video|my camera|webcam)\b/i;
const SETTINGS_HINT = /\b(settings?|selector|picker|dropdown|menu|filter|language|search|profile)\b/i;

function metadata(el: Element): string {
  return [
    el.id,
    el.getAttribute('class'),
    el.getAttribute('data-testid'),
    el.getAttribute('data-role'),
    el.getAttribute('aria-label'),
  ].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ');
}

function context(el: Element, depth = 4): string {
  const values: string[] = [];
  let current: Element | null = el;
  for (let i = 0; current && i < depth; i++, current = current.parentElement) {
    values.push(metadata(current));
  }
  return values.join(' ');
}

export function visible(el: Element): boolean {
  const rect = el.getBoundingClientRect();
  const style = window.getComputedStyle(el);
  return (
    rect.width > 0 && rect.height > 0 &&
    style.display !== 'none' && style.visibility !== 'hidden' &&
    el.getAttribute('aria-hidden') !== 'true'
  );
}

function liveVideo(video: HTMLVideoElement): boolean {
  return visible(video) === true &&
    video.videoWidth > 0 &&
    video.videoHeight > 0 &&
    video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
    !video.paused &&
    !video.ended;
}

export function findRemoteVideo(): HTMLVideoElement | null {
  const videos = Array.from(document.querySelectorAll('video'))
    .filter(liveVideo);
  if (!videos.length) return null;

  const ranked = videos.map(video => {
    const hint = context(video);
    let score = 0;
    if (REMOTE_HINT.test(hint)) score += 100;
    if (LOCAL_HINT.test(hint)) score -= 120;
    if (!video.muted && video.volume > 0) score += 28;
    if (video.muted) score -= 14;
    const rect = video.getBoundingClientRect();
    score += Math.min(20, rect.width * rect.height / 30_000);
    return { video, score, hint };
  }).sort((a, b) => b.score - a.score);

  const first = ranked[0];
  const second = ranked[1];
  if (!first || LOCAL_HINT.test(first.hint)) return null;

  // A single visible video could be the local preview. Only trust it if
  // its context explicitly identifies it as the remote/partner feed.
  if (ranked.length === 1 && !REMOTE_HINT.test(first.hint)) return null;

  // Prefer an explicitly identified remote video. Otherwise require a
  // meaningful score gap between two distinct live video elements.
  if (REMOTE_HINT.test(first.hint)) return first.video;
  if (second && first.score >= second.score + 15 && !first.video.muted) {
    return first.video;
  }

  return null;
}

export function findLocalVideo(): HTMLVideoElement | null {
  return Array.from(document.querySelectorAll('video'))
    .filter(liveVideo)
    .find(v => LOCAL_HINT.test(context(v))) ?? null;
}

const COUNTRY_SELECTOR = [
  '[data-country]',
  '[data-country-code]',
  '[data-region]',
  '[data-region-code]',
  '[class*="country" i]',
  '[id*="country" i]',
  '[class*="flag" i]',
  'img[alt]',
  'img[title]',
  'img[src*="/flag" i]',
  '[aria-label*="country" i]',
  '[title*="country" i]',
].join(',');

export interface CountryScan {
  result: CountryResult | null;
  ambiguous: boolean;
}

function sharedScope(el: Element, remote: HTMLVideoElement): boolean {
  // Avoid document/body as a scope: that would also include the site's
  // language selector and unrelated controls.
  let current: Element | null = remote.parentElement;
  for (let i = 0; current && i < 3; i++, current = current.parentElement) {
    if (current === document.body || current === document.documentElement) break;
    if (current.contains(el)) return true;
  }
  return false;
}

function candidate(el: Element, remote: HTMLVideoElement): CountryResult | null {
  if (!visible(el)) return null;
  const meta = context(el, 3);
  // Exclude the user's own country, account and setting controls.
  if (LOCAL_HINT.test(meta) || SETTINGS_HINT.test(meta)) return null;
  if (el.closest('select, option, [role="combobox"], [role="listbox"]')) return null;

  const nearby = sharedScope(el, remote);
  const partner = REMOTE_HINT.test(meta);
  const proximityBonus = nearby ? 24 : partner ? 20 : 0;
  let code: string | null = null;
  let source = '';
  let score = 0;

  const submit = (value: string | null, base: number, kind: string) => {
    if (value && base > score) {
      code = value;
      source = kind;
      score = base;
    }
  };

  for (const attr of ['data-country-code', 'data-region-code', 'data-country', 'data-region']) {
    const value = el.getAttribute(attr);
    if (value) submit(countryFromLabel(value, true), 90, attr);
  }

  for (const attr of ['alt', 'title', 'aria-label']) {
    const value = el.getAttribute(attr);
    if (value && value.length < 60) submit(countryFromLabel(value), 63, attr);
  }

  for (const attr of ['src', 'class']) {
    const value = el.getAttribute(attr);
    if (value) submit(countryFromFlagAsset(value), 60, 'flag asset');
  }

  const semantic = /\b(country|flag|region)\b/i.test(metadata(el));
  // Restrict text matching to short, explicit country/flag labels.
  if (semantic) {
    const value = (el.textContent ?? '').trim();
    if (value.length > 0 && value.length <= 45) {
      submit(countryFromLabel(value, true), 66, 'country label');
    }
  }

  if (!code) return null;
  // Global candidates require explicit country metadata or a remote hint.
  if (!nearby && !partner && score < 90) return null;

  return {
    code,
    score: score + proximityBonus,
    source: nearby ? `${source} (video scope)` : source,
  };
}

export function scanCountry(remote: HTMLVideoElement): CountryScan {
  const byCountry = new Map<string, CountryResult>();
  const nodes = document.querySelectorAll(COUNTRY_SELECTOR);
  // Bound the scan even if a future site version adds thousands of nodes.
  for (const el of Array.from(nodes).slice(0, 400)) {
    const result = candidate(el, remote);
    if (!result || result.score < 80) continue;
    const previous = byCountry.get(result.code);
    if (!previous || result.score > previous.score) {
      byCountry.set(result.code, result);
    }
  }

  const ranked = [...byCountry.values()].sort((a, b) => b.score - a.score);
  const best = ranked[0];
  const second = ranked[1];
  if (!best) return { result: null, ambiguous: false };
  if (second && best.score - second.score < 18) {
    return { result: null, ambiguous: true };
  }
  return { result: best, ambiguous: false };
}

const NEXT_LABELS = new Set([
  'next', 'next chat', 'next person', 'next partner',
  'skip', 'skip person',
  'suivant', 'suivante',
  'siguiente', 'saltar',
  'proximo', 'próximo',
  'weiter', 'nächster',
  'avanti',
  'sonraki',
  'dalej',
  'следующий',
]);

function normalizedLabel(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function findNextButton(): HTMLElement | null {
  const known = inspectOmeControl();
  // If OmeTV's confirmed custom control is present, its disabled/start
  // state must not be bypassed by a fallback selector.
  if (known.present) return known.button && visible(known.button) ? known.button : null;

  const candidates = Array.from(document.querySelectorAll<HTMLElement>(
    'button, [role="button"], input[type="button"]',
  ));
  const ranked: { el: HTMLElement; score: number }[] = [];

  for (const el of candidates) {
    if (!visible(el) || el.getAttribute('aria-disabled') === 'true') continue;
    if (el instanceof HTMLButtonElement && el.disabled) continue;
    if (el instanceof HTMLInputElement && el.disabled) continue;
    if (SETTINGS_HINT.test(context(el, 2))) continue;

    const actions = [
      el.getAttribute('data-action'),
      el.getAttribute('data-testid'),
      el.id,
    ].filter(Boolean).join(' ').toLowerCase();
    const labels = [
      el.getAttribute('aria-label'),
      el.getAttribute('title'),
      el instanceof HTMLInputElement ? el.value : null,
      el.textContent?.trim(),
    ].filter((v): v is string => Boolean(v) && (v?.length ?? 0) <= 35);

    const explicit = /(?:^|[\s_-])(next|skip)(?:$|[\s_-])/.test(actions);
    const labeled = labels.some(label => NEXT_LABELS.has(normalizedLabel(label)));
    let score = explicit ? 80 : 0;
    if (labeled) score += 65;
    // Favor semantic actions over generic duplicated labels.
    if (score > 0) ranked.push({ el, score });
  }

  ranked.sort((a, b) => b.score - a.score);
  const first = ranked[0];
  const second = ranked[1];
  if (!first) return null;
  if (second && first.score - second.score < 20) return null;
  return first.el;
}

// No frame analysis, recording or networking: the stream/track identity is
// used solely to recognize local DOM session boundaries.
const videoIds = new WeakMap<HTMLVideoElement, number>();
const streamIds = new WeakMap<object, number>();
let nextId = 1;

export function videoSessionKey(video: HTMLVideoElement): string {
  if (!videoIds.has(video)) videoIds.set(video, nextId++);
  const stream = video.srcObject;
  if (stream && typeof stream === 'object') {
    if (!streamIds.has(stream)) streamIds.set(stream, nextId++);
    if (stream instanceof MediaStream) {
      const trackIds = stream.getVideoTracks().map(t => t.id).join(',');
      return `v${videoIds.get(video)}:s${streamIds.get(stream)}:${trackIds}`;
    }
    return `v${videoIds.get(video)}:s${streamIds.get(stream)}`;
  }
  return `v${videoIds.get(video)}:${video.currentSrc}`;
}
