import { browser } from 'wxt/browser';
import type { Preferences } from './types';
import { isCountryCode } from './countries';

export const PREFS_KEY = 'ometvGuardPreferences';

export const DEFAULT_PREFERENCES: Preferences = {
  countryEnabled: false,
  targetCountries: ['BR'],
  debug: false,
  reducePromotions: false,
};

export function sanitizePreferences(input: unknown): Preferences {
  const x = input && typeof input === 'object'
    ? input as Partial<Preferences>
    : {};
  const countries = Array.isArray(x.targetCountries)
    ? x.targetCountries.filter((v): v is string =>
        typeof v === 'string' && isCountryCode(v.toUpperCase()))
      .map(v => v.toUpperCase())
    : DEFAULT_PREFERENCES.targetCountries;

  return {
    countryEnabled: x.countryEnabled === true,
    targetCountries: [...new Set(countries)],
    debug: x.debug === true,
    reducePromotions: x.reducePromotions === true,
  };
}

export async function readPreferences(): Promise<Preferences> {
  const result = await browser.storage.local.get(PREFS_KEY);
  return sanitizePreferences(result[PREFS_KEY]);
}

export async function writePreferences(value: Preferences): Promise<Preferences> {
  const next = sanitizePreferences(value);
  await browser.storage.local.set({ [PREFS_KEY]: next });
  return next;
}
