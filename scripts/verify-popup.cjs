const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(4000);
    page.on('pageerror', error => console.error(error));
    const root = path.resolve('prebuilt/chrome-mv3');
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      const file = path.resolve(root, '.' + url.pathname);
      if (url.hostname !== 'popup.test' || !file.startsWith(root + path.sep) || !fs.existsSync(file)) return route.abort();
      return route.fulfill({ path: file });
    });
    await page.addInitScript(() => {
      const legacy = {countryEnabled:true,targetCountries:['BR'],debug:false,reducePromotions:true};
      const data = JSON.parse(localStorage.data || JSON.stringify({ometvGuardPreferences:legacy}));
      window.messages = 0;
      window.browser = {
        runtime:{id:'fixture'},
        tabs:{
          query:async () => [{id:1,url:'https://chatroulette.com/app'}],
          sendMessage:async () => { window.messages++; throw Error('unexpected message'); }
        },
        storage:{local:{
          get:async key => ({[key]:data[key]}),
          set:async patch => {localStorage.data = JSON.stringify(Object.assign(data,patch));}
        }}
      };
    });
    await page.goto('https://popup.test/popup.html');
    await page.getByText('Active tab · Chatroulette /app').waitFor();
    await page.getByLabel('Search country').fill('Spain');
    await page.getByLabel('Spain · ES').check();
    await page.getByLabel('Search language').fill('Spanish');
    await page.getByLabel('Spanish · es').check();
    await page.getByLabel('Search language').fill('English');
    await page.getByLabel('English · en').check();
    await page.getByLabel('Local preference').selectOption('women');
    assert.equal(await page.locator('input:disabled').count(),3);
    const data = await page.evaluate(() => JSON.parse(localStorage.data));
    assert.deepEqual(data.ometvGuardPreferences,{countryEnabled:true,targetCountries:['BR'],debug:false,reducePromotions:true});
    assert.deepEqual(data['countryGuard.chatroulette.v2'].targetLanguages,['es','en']);
    await page.reload();
    await page.getByText('es, en',{exact:true}).waitFor();
    assert.equal(await page.getByLabel('Local preference').inputValue(),'women');
    await page.getByRole('button',{name:'Clear'}).first().click();
    await page.getByText('Saved locally (0)').waitFor();
    await page.getByLabel('Platform').selectOption('ometv');
    await page.getByTitle('Remove Brazil').waitFor();
    assert.equal(await page.getByRole('switch',{name:/Country filter/}).getAttribute('aria-checked'),'true');
    assert.equal(await page.evaluate(() => window.messages),0);
    console.log('Popup fixture passed');
  } finally { await browser.close(); }
})();
