import { useState, useEffect } from 'react';
import { browser } from 'wxt/browser';
import { CHAT_KEY, chatSettings } from '../../src/settings';
import { chatCapabilities } from '../../src/platforms';
import { searchCountries } from '../../src/countries';
import { searchLanguages } from '../../src/languages';

function List({type, selected, update}: {
  type: 'country' | 'language';
  selected: string[];
  update: (codes: string[]) => void;
}) {
  const [query, search] = useState('');
  const country = type === 'country';
  const label = country ? 'Country' : 'Language';
  const items = country ? searchCountries(query.trim()) : searchLanguages(query);
  const [state, detail] = chatCapabilities[type];
  return <section className="rounded-2xl border bg-white p-4">
    <label className="font-semibold"><input type="checkbox" disabled /> {label} filter · {state}</label>
    <p className="my-2 text-xs text-slate-600">{detail}</p>
    <button className="float-right text-teal-700" disabled={!selected.length}
      onClick={() => update([])}>Clear</button>
    <p className="text-xs">Saved locally ({selected.length})</p>
    <p className="break-words text-xs">{selected.join(', ')}</p>
    <input type="search" aria-label={'Search ' + type} placeholder={country ? 'Search countries…' : 'Search languages…'}
      className="my-2 w-full rounded-lg border p-2" value={query} onChange={e => search(e.target.value)} />
    <div className="max-h-32 overflow-auto">
      {!items.length && <p>No results</p>}
      {items.map(({code,name}) => <label key={code} className="block p-1">
        <input type="checkbox" className="accent-teal-700" checked={selected.includes(code)}
          onChange={e => update(e.target.checked ? [...selected,code] : selected.filter(c => c !== code))} />
        {' '}{name} · {code}
      </label>)}
    </div>
  </section>;
}

export default function ChatPanel({active, failed}: {active:boolean; failed:boolean}) {
  const [prefs, set] = useState<ReturnType<typeof chatSettings>>();
  const [saving, busy] = useState(false);
  const [error, report] = useState('');
  useEffect(() => {
    void browser.storage.local.get(CHAT_KEY).then(data => set(chatSettings(data[CHAT_KEY])))
      .catch(() => report('Error loading preferences. Reopen the popup.'));
  }, []);
  async function save(patch: Partial<ReturnType<typeof chatSettings>>) {
    if (!prefs || saving) return;
    busy(true);
    const next = chatSettings({...prefs, ...patch});
    try {
      await browser.storage.local.set({[CHAT_KEY]: next});
      set(next);
      report('');
    } catch { report('Error saving preferences. Changes were not saved.'); }
    finally { busy(false); }
  }
  return <main className="bg-mist p-4 text-sm">
    <h1 className="text-lg font-bold">Country Guard · 0.2.0</h1>
    <p role="status">{failed ? 'Error reading tab' : active ? 'Active tab · Chatroulette /app' : 'Waiting for Chatroulette /app'}</p>
    <p className="my-2 text-xs">Connection status · Unknown. Local lists only. No site settings or matches are changed.</p>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {prefs && <fieldset disabled={saving} className="min-w-0 space-y-3">
      <List type="country" selected={prefs.targetCountries} update={targetCountries => void save({targetCountries})} />
      <List type="language" selected={prefs.targetLanguages} update={targetLanguages => void save({targetLanguages})} />
      <section className="rounded-2xl border bg-white p-4">
        <label className="font-semibold"><input type="checkbox" disabled /> Gender filter · {chatCapabilities.gender[0]}</label>
        <p className="my-2 text-xs">{chatCapabilities.gender[1]}</p>
        <label>Local preference <select className="rounded border p-1" value={prefs.targetGender}
          onChange={e => void save({targetGender:e.target.value})}>
          <option value="everyone">Everyone</option><option value="men">Men</option><option value="women">Women</option>
        </select></label>
      </section>
      <label className="block"><input type="checkbox" checked={prefs.debug}
        onChange={e => void save({debug:e.target.checked})} /> Debug mode · {prefs.debug ? 'Active' : 'Disabled'}</label>
      {prefs.debug && <p className="font-mono text-xs">Storage v{prefs.version} · {prefs.targetCountries.length} countries · {prefs.targetLanguages.length} languages · Tab match {failed ? 'unknown' : String(active)} · No page script</p>}
    </fieldset>}
  </main>;
}
