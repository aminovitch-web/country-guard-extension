import { detectPlatform, type Platform } from '../../src/platforms';
import ChatPanel from './ChatPanel';
import { useEffect, useMemo, useRef, useState } from 'react';
import { browser } from 'wxt/browser';
import { countryName, flagEmoji, searchCountries } from '../../src/countries';
import { DEFAULT_PREFERENCES, readPreferences, writePreferences } from '../../src/preferences';
import type { CameraState, CommandResult, Preferences, StatusSnapshot } from '../../src/types';

const cameraMessages: Record<CameraState, { title: string; detail: string }> = {
  active: { title: 'Camera active', detail: 'A local video preview was detected.' },
  granted: { title: 'Camera permitted', detail: 'Browser permission is granted; the site still needs to start the stream.' },
  denied: { title: 'Camera blocked', detail: 'Allow camera access from the lock/permissions icon, then reload the page.' },
  prompt: { title: 'Permission required', detail: 'Start a chat and accept the browser camera prompt.' },
  insecure: { title: 'Camera unavailable', detail: 'Use the secure HTTPS version of the site with media support.' },
  unknown: { title: 'Camera status unknown', detail: 'Check the site permission icon if the camera does not start.' },
};

function Switch({ checked, onChange, label, detail }: {
  checked: boolean;
  onChange: () => void;
  label: string;
  detail?: string;
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={onChange}
      className="flex w-full items-center justify-between gap-3 text-left">
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{label}</span>
        {detail && <span className="mt-1 block text-xs leading-4 text-slate-500">{detail}</span>}
      </span>
      <span aria-hidden="true" className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-accent' : 'bg-slate-300'}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${checked ? 'translate-x-5' : 'translate-x-0.5'}`} />
      </span>
    </button>
  );
}

function statusColor(state: StatusSnapshot['state'] | undefined) {
  if (state === 'accepted') return 'bg-emerald-500';
  if (state === 'skipped') return 'bg-sky-500';
  if (state === 'ambiguous' || state === 'skip-pending') return 'bg-amber-500';
  return 'bg-slate-400';
}

async function sendToCurrentTab(message: { type: 'GUARD_GET_STATUS' | 'GUARD_SKIP_NOW' }): Promise<CommandResult> {
  const tabs = await browser.tabs.query({ active: true, currentWindow: true });
  const tabId = tabs[0]?.id;
  if (tabId === undefined) throw new Error('No active browser tab.');
  const result = await browser.tabs.sendMessage(tabId, message) as CommandResult;
  if (!result || typeof result.ok !== 'boolean') {
    throw new Error('Open the supported site in the active tab and reload the page.');
  }
  return result;
}

export default function App() {
  const [active, setActive] = useState<Platform | null>(null);
  const [choice, setChoice] = useState<Platform>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void browser.tabs.query({active:true, currentWindow:true}).then(([tab]) => {
      setActive(detectPlatform(tab?.url));
    }).catch(() => setFailed(true));
  }, []);
  const selected = choice ?? active ?? 'ometv';
  return <>
    <label className="block bg-mist px-5 py-3 text-xs font-semibold">Platform
      <select className="ml-3 rounded-lg bg-white p-2" value={selected}
        onChange={e => setChoice(e.target.value as Platform)}>
        <option value="ometv">OmeTV</option>
        <option value="chatroulette">Chatroulette</option>
      </select>
    </label>
    {selected === 'chatroulette'
      ? <ChatPanel active={active === 'chatroulette'} failed={failed} />
      : <OmePanel active={active === 'ometv'} failed={failed} />}
  </>;
}

function OmePanel({active, failed}: {active:boolean; failed:boolean}) {
  const [prefs, setPrefs] = useState<Preferences>(DEFAULT_PREFERENCES);
  const preferenceRef = useRef<Preferences>(DEFAULT_PREFERENCES);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusSnapshot | null>(null);
  const [connection, setConnection] = useState('Open the site to connect.');
  const [notice, setNotice] = useState('');
  const [ready, setReady] = useState(false);
  const [skipping, setSkipping] = useState(false);

  useEffect(() => {
    let alive = true;
    void readPreferences().then(value => {
      if (!alive) return;
      preferenceRef.current = value;
      setPrefs(value);
      setReady(true);
    }).catch(() => {
      if (!alive) return;
      setNotice('Could not load preferences. Reload the extension.');
    });

    async function refresh() {
      if (!active) {
        setStatus(null);
        setConnection(failed ? 'Error reading tab' : 'Waiting for an OmeTV tab');
        return;
      }
      try {
        const response = await sendToCurrentTab({ type: 'GUARD_GET_STATUS' });
        if (!alive) return;
        setStatus(response.status);
        setConnection('Active · OmeTV');
      } catch {
        if (!alive) return;
        setStatus(null);
        setConnection('Open the supported site in this tab, then reload it.');
      }
    }

    void refresh();
    const timer = setInterval(() => void refresh(), 1000);
    return () => { alive = false; clearInterval(timer); };
  }, [active, failed]);

  const available = useMemo(() => searchCountries(query), [query]);

  async function change(patch: Partial<Preferences>) {
    if (!ready) return;
    const updated = { ...preferenceRef.current, ...patch };
    preferenceRef.current = updated;
    setPrefs(updated);
    try {
      await writePreferences(updated);
      setNotice('');
    } catch {
      setNotice('Unable to save settings. Please try again.');
    }
  }

  function toggleCountry(code: string) {
    const current = preferenceRef.current.targetCountries;
    const selected = current.includes(code);
    void change({
      targetCountries: selected ? current.filter(c => c !== code) : [...current, code],
    });
  }

  async function skipNow() {
    setSkipping(true);
    setNotice('');
    try {
      const result = await sendToCurrentTab({ type: 'GUARD_SKIP_NOW' });
      setStatus(result.status);
      if (!result.ok) setNotice(result.error);
    } catch {
      setNotice('Open and reload the page before using Skip.');
    } finally {
      setSkipping(false);
    }
  }

  const camera = cameraMessages[status?.camera ?? 'unknown'];

  return (
    <main className="min-h-full bg-mist pb-5">
      <header className="bg-white px-5 pb-4 pt-5">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-xl text-white" aria-hidden="true">◎</div>
          <div>
            <h1 className="text-[17px] font-bold tracking-tight text-ink">Country Guard</h1>
            <p className="mt-0.5 text-xs text-slate-500">Local filters · 0.2.0</p>
          </div>
        </div>
        <div className="mt-5 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <span className={`h-2 w-2 rounded-full ${status ? 'bg-emerald-500' : 'bg-slate-400'}`} />
            {connection}
          </span>
          <span className="text-[10px] font-semibold text-teal-700">LOCAL ONLY</span>
        </div>
      </header>

      <div className="space-y-3 px-4 pt-4">
        {/* Current match */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${statusColor(status?.state)}`} />
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Current match</h2>
          </div>
          <div className="mt-3 flex items-center gap-2">
            {status?.country ? (
              <>
                <span className="text-2xl">{flagEmoji(status.country.code)}</span>
                <span className="text-xl font-bold tracking-tight text-ink">{countryName(status.country.code)}</span>
              </>
            ) : <span className="text-xl font-bold tracking-tight text-ink">Waiting</span>}
          </div>
          <p className="mt-2 text-xs leading-5 text-slate-500">
            {status?.message ?? 'Connect to an active page to see the current match.'}
          </p>
          <button type="button" onClick={() => void skipNow()}
            disabled={!status?.nextAvailable || skipping}
            className="mt-4 w-full rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40">
            {skipping ? 'Skipping…' : 'Skip now'}
          </button>
          {notice && <p role="status" className="mt-2 text-xs leading-4 text-amber-700">{notice}</p>}
        </section>

        {/* Country filter */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <Switch checked={prefs.countryEnabled} onChange={() => void change({ countryEnabled: !prefs.countryEnabled })}
            label="Country filter" detail="Skip other countries after connection. Camera stays live." />
          <div className="mt-3 flex gap-2">
            {['BR', 'ES', 'CO'].map(code => (
              <button key={code} type="button" disabled={!ready}
                className="flex-1 rounded-lg bg-teal-50 py-2 text-xs font-semibold text-teal-800"
                onClick={() => void change({ countryEnabled: true, targetCountries: [code] })}>
                {countryName(code)} only
              </button>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between">
            <h2 className="text-xs font-semibold text-ink">Target countries <span className="font-normal text-slate-500">({prefs.targetCountries.length})</span></h2>
            <button type="button" onClick={() => void change({ targetCountries: [] })}
              className="text-xs font-medium text-teal-700 hover:underline"
              disabled={prefs.targetCountries.length === 0}>Clear</button>
          </div>
          {prefs.targetCountries.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {prefs.targetCountries.map(code => (
                <button key={code} type="button" onClick={() => toggleCountry(code)}
                  title={`Remove ${countryName(code)}`}
                  className="flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-medium text-teal-800">
                  {flagEmoji(code)} {countryName(code)} <span aria-hidden="true">×</span>
                </button>
              ))}
            </div>
          ) : <p className="mt-2 text-xs text-amber-700">Choose at least one country to use auto-skip.</p>}
          <div className="mt-3">
            <label htmlFor="country-search" className="sr-only">Search countries</label>
            <input id="country-search" value={query} onChange={e => setQuery(e.target.value)}
              placeholder="Search countries…" autoComplete="off"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-ink placeholder:text-slate-400" />
          </div>
          <div className="mt-2 max-h-36 overflow-y-auto rounded-lg border border-slate-100 p-1" role="group" aria-label="Select target countries">
            {available.length ? available.map(({ code, name }) => (
              <label key={code} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-slate-50">
                <input type="checkbox" checked={prefs.targetCountries.includes(code)}
                  onChange={() => toggleCountry(code)} className="h-4 w-4 accent-teal-700" />
                <span className="text-sm">{flagEmoji(code)}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-ink">{name}</span>
                <span className="text-[10px] text-slate-400">{code}</span>
              </label>
            )) : <p className="p-3 text-xs text-slate-500">No matching countries.</p>}
          </div>
        </section>

        {/* Other settings */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
          <div>
            <h2 className="text-sm font-semibold text-ink">Camera</h2>
            <div className="mt-2 rounded-lg bg-slate-50 p-3">
              <p className="text-xs font-semibold text-ink">{camera.title}</p>
              <p className="mt-1 text-xs leading-4 text-slate-500">{camera.detail}</p>
            </div>
          </div>
          <div className="border-t border-slate-100 pt-4">
            <Switch checked={prefs.reducePromotions} onChange={() => void change({ reducePromotions: !prefs.reducePromotions })}
              label="Reduce promotional clutter" detail="Hide only explicitly marked, non-interactive ad containers." />
          </div>
          <div className="border-t border-slate-100 pt-4">
            {prefs.debug && status?.country && <p className="text-xs">{status.country.source} · {status.country.score}</p>}
            <Switch checked={prefs.debug} onChange={() => void change({ debug: !prefs.debug })}
              label="Debug logs" detail="Show decision logs in the page console." />
          </div>
        </section>
      </div>
    </main>
  );
}