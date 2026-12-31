// ISO 3166-1 alpha-2 codes. Intl.DisplayNames supplies localized country names
// without network access or a large dependency.
const CODES = (
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'
).split(' ');

const SET = new Set(CODES);
const LOCALES = ['en', 'fr', 'es', 'pt', 'de', 'it', 'tr', 'pl', 'ru', 'id', 'ar'];
const english = new Intl.DisplayNames(['en'], { type: 'region' });

export const COUNTRIES = CODES.map(code => ({
  code,
  name: english.of(code) ?? code,
})).sort((a, b) => a.name.localeCompare(b.name, 'en'));

export function isCountryCode(value: string): boolean {
  return SET.has(value.toUpperCase());
}

export function countryName(code: string): string {
  return english.of(code.toUpperCase()) ?? code;
}

export function flagEmoji(code: string): string {
  if (!isCountryCode(code)) return '';
  return [...code.toUpperCase()]
    .map(c => String.fromCodePoint(c.charCodeAt(0) + 127397))
    .join('');
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const nameToCode = new Map<string, string>();
for (const locale of LOCALES) {
  const display = new Intl.DisplayNames([locale], { type: 'region' });
  for (const code of CODES) {
    const name = display.of(code);
    if (name) nameToCode.set(normalize(name), code);
  }
}
// Common aliases not always returned by Intl.
for (const [name, code] of [
  ['USA', 'US'], ['United States of America', 'US'],
  ['UK', 'GB'], ['Great Britain', 'GB'],
  ['Brasil', 'BR'], ['Brazil', 'BR'],
  ['Türkiye', 'TR'], ['Turkey', 'TR'],
  ['South Korea', 'KR'], ['Republic of Korea', 'KR'],
  ['Russia', 'RU'], ['Vietnam', 'VN'],
]) {
  if (name && code) nameToCode.set(normalize(name), code);
}

export function countryFromFlag(value: string): string | null {
  const match = value.match(/[\u{1F1E6}-\u{1F1FF}]{2}/u);
  if (!match) return null;
  const code = [...match[0]].map(c =>
    String.fromCharCode((c.codePointAt(0) ?? 0) - 127397),
  ).join('');
  return isCountryCode(code) ? code : null;
}

// Parse only a country-like label, not arbitrary paragraph text. Match exact
// country names and explicit prefixes to reduce false positives.
export function countryFromLabel(value: string, allowRawCode = false): string | null {
  const trimmed = value.trim();
  const flag = countryFromFlag(trimmed);
  if (flag) return flag;
  if (allowRawCode && /^[A-Za-z]{2}$/.test(trimmed) && isCountryCode(trimmed)) {
    return trimmed.toUpperCase();
  }
  let key = normalize(trimmed);
  key = key.replace(/^(country|from|region|location|pays|pais|land|paese)\s+/, '');
  const exact = nameToCode.get(key);
  return exact ?? null;
}

export function countryFromFlagAsset(value: string): string | null {
  // Example: /flags/br.svg, flag-icon-br, fi-br, flag-br.
  // Don't interpret arbitrary filenames or URL query parameters as country data.
  const patterns = [
    /(?:^|[\s/_-])flag-icon[-_](?<code>[a-z]{2})(?=$|[\s._/-])/i,
    /(?:^|\s)fi[-_](?<code>[a-z]{2})(?=$|\s)/i,
    /(?:^|[\s/_-])flags?[\/_-](?<code>[a-z]{2})(?=$|[\s._/-])/i,
  ];
  for (const pattern of patterns) {
    const code = value.match(pattern)?.groups?.code?.toUpperCase();
    if (code && isCountryCode(code)) return code;
  }
  return null;
}

export function searchCountries(query: string) {
  const q = normalize(query);
  if (!q) return COUNTRIES;
  return COUNTRIES.filter(c =>
    normalize(c.name).includes(q) || c.code.toLowerCase().includes(q),
  );
}
