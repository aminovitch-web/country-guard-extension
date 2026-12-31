import { browser } from 'wxt/browser';
import type { Preferences } from './types';
import { sanitizePreferences } from './settings';
export { DEFAULT_PREFERENCES, sanitizePreferences } from './settings';

export const PREFS_KEY = 'ometvGuardPreferences';

export async function readPreferences(): Promise<Preferences> {
  const result = await browser.storage.local.get(PREFS_KEY);
  return sanitizePreferences(result[PREFS_KEY]);
}

export async function writePreferences(value: Preferences): Promise<Preferences> {
  const next = sanitizePreferences(value);
  await browser.storage.local.set({ [PREFS_KEY]: next });
  return next;
}
