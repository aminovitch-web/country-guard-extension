import { isCountryCode } from './countries.ts';
import { languages } from './languages.ts';
import type { Preferences } from './types';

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


export const CHAT_KEY = 'countryGuard.chatroulette.v2';

export function chatSettings(value?: unknown) {
  const x = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const codes = Array.isArray(x.targetLanguages) ? x.targetLanguages : [];
  const gender = x.targetGender;
  return {
    version: 2,
    targetCountries: sanitizePreferences({targetCountries: Array.isArray(x.targetCountries) ? x.targetCountries : []}).targetCountries,
    targetLanguages: [...new Set(codes.filter((v): v is string => typeof v === 'string')
      .map(v => v.toLowerCase()).filter(v => Object.hasOwn(languages, v)))],
    targetGender: gender === 'women' || gender === 'men' ? gender : 'everyone',
    countryEnabled: false, languageEnabled: false, genderEnabled: false,
    debug: x.debug === true,
  };
}
