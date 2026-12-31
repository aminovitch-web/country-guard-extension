import assert from 'node:assert/strict';
import test from 'node:test';
import { COUNTRIES, countryFromFlag, countryFromFlagAsset, countryFromLabel, searchCountries } from '../src/countries.ts';

test('country list includes the complete ISO 3166-1 alpha-2 set', () => {
  assert.equal(COUNTRIES.length, 249);
  assert.equal(new Set(COUNTRIES.map(country => country.code)).size, 249);
});
test('recognizes localized labels', () => {
  assert.equal(countryFromLabel('Brasil'), 'BR');
  assert.equal(countryFromLabel('Country: France'), 'FR');
  assert.equal(countryFromLabel('Estados Unidos'), 'US');
});
test('recognizes country flags and explicit asset patterns', () => {
  assert.equal(countryFromFlag('🇧🇷'), 'BR');
  assert.equal(countryFromFlagAsset('/assets/flags/br.svg'), 'BR');
  assert.equal(countryFromFlagAsset('flag-icon-fr'), 'FR');
});
test('does not interpret arbitrary text as a country', () => {
  assert.equal(countryFromLabel('some random conversation about Brazil'), null);
  assert.equal(countryFromLabel('BR'), null);
  assert.equal(countryFromLabel('BR', true), 'BR');
  assert.equal(countryFromFlagAsset('/avatar/br.svg'), null);
});
test('supports country search', () => {
  assert.ok(searchCountries('Brazil').some(item => item.code === 'BR'));
  assert.ok(searchCountries('BR').some(item => item.code === 'BR'));
});
