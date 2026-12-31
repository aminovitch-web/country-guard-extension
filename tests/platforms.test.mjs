import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPlatform, chatCapabilities } from '../src/platforms.ts';
import { chatSettings, sanitizePreferences } from '../src/settings.ts';
import { searchLanguages } from '../src/languages.ts';

test('HTTPS hosts and application path are exact', () => {
  for (const host of ['ome.tv','www.ome.tv']) assert.equal(detectPlatform('https://' + host + '/'), 'ometv');
  for (const path of ['/app','/app/?x=1','/app#session'])
    assert.equal(detectPlatform('https://chatroulette.com' + path), 'chatroulette');
  for (const url of [undefined,'bad','http://chatroulette.com/app','https://chatroulette.com.evil/app',
    'https://chatroulette.com/apple','https://ome.tv@evil.example/','https://chatroulette.com:8080/app'])
    assert.equal(detectPlatform(url), null);
});
test('0.1.6 settings survive read and save without enabling new options', () => {
  const legacy = {countryEnabled:true,targetCountries:['BR','ES'],debug:true,reducePromotions:true};
  assert.deepEqual(sanitizePreferences(legacy),legacy);
  assert.deepEqual(sanitizePreferences({targetCountries:[]}).targetCountries,[]);
  assert.deepEqual(sanitizePreferences(null).targetCountries,['BR']);
});
test('independent lists normalize ISO codes without deriving languages', () => {
  const chat = chatSettings({targetCountries:['br','BR','ZZ',null,'CO']});
  assert.deepEqual(chat.targetCountries,['BR','CO']);
  assert.deepEqual(chat.targetLanguages,[]);
  assert.deepEqual(chatSettings().targetCountries,[]);
  assert.deepEqual(chatSettings(chat),chat);
});
test('language catalogue, search and invalid codes', () => {
  assert.equal(searchLanguages('').length,12);
  assert.deepEqual(searchLanguages('PORTU'),[{code:'pt',name:'Portuguese'}]);
  assert.deepEqual(chatSettings({targetLanguages:['EN','es','en','zz',5,'constructor']}).targetLanguages,['en','es']);
});
test('gender preference accepts only the observed choices', () => {
  for (const g of ['women','men','everyone']) assert.equal(chatSettings({targetGender:g}).targetGender,g);
  for (const g of [true,'estimated',[],null]) assert.equal(chatSettings({targetGender:g}).targetGender,'everyone');
});
test('stored activation flags cannot override unavailable capabilities', () => {
  const input = chatSettings({countryEnabled:true,languageEnabled:true,genderEnabled:true,debug:'true'});
  for(const key of ['country','language','gender']) {
    assert.equal(input[key+'Enabled'],false);
    assert.ok(['Unsupported','Unavailable'].includes(chatCapabilities[key][0]));
  }
  assert.equal(input.debug,false);
});
