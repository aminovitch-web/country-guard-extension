import { browser } from 'wxt/browser';
import { countryName } from '../src/countries';
import { findNextButton, findRemoteVideo, scanCountry, videoSessionKey } from '../src/dom';
import { inspectCamera } from '../src/camera';
import { connectionSessionKey, inspectOmeControl, scanOmeConnection } from '../src/ome-adapter';
import { updatePromotions } from '../src/promotions';
import { DEFAULT_PREFERENCES, PREFS_KEY, readPreferences, sanitizePreferences } from '../src/preferences';
import type { CameraState, CommandResult, CountryResult, MatchState, PopupMessage, Preferences, StatusSnapshot } from '../src/types';

const POLL_INTERVAL = 250;
const SESSION_SETTLE = 1100;
const COUNTRY_STABLE = 650;


const SKIP_COOLDOWN = 2400;

interface Session {
  key: string;
  firstSeen: number;
  lastCountry: string | null;
  countrySince: number;
  skipIssued: boolean;
}

export default defineContentScript({
  matches: ['https://ome.tv/*', 'https://www.ome.tv/*'],
  runAt: 'document_idle',
  allFrames: false,

  async main() {
    let prefs: Preferences = DEFAULT_PREFERENCES;
    try {
      prefs = await readPreferences();
    } catch (error) {
      console.warn('[Country Guard] Preference read failed; using safe defaults.', error);
    }

    let session: Session | null = null;
    let lastActionAt: number | null = null;
    let camera: CameraState = 'unknown';
    let lastCameraCheck = 0;
    let lastLog = '';
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;

    let status: StatusSnapshot = {
      state: 'waiting-video',
      message: 'Waiting for an OmeTV connection message.',
      country: null,
      camera,
      lastActionAt,
      videoDetected: false,
      nextAvailable: false,
      updatedAt: Date.now(),
    };

    function debug(message: string, data?: unknown) {
      if (!prefs.debug) return;
      if (message === lastLog && data === undefined) return;
      lastLog = message;
      console.debug('[Country Guard]', message, data ?? '');
    }

    function setStatus(state: MatchState, message: string, country: CountryResult | null, hasVideo: boolean) {
      status = {
        state, message, country, camera, lastActionAt,
        videoDetected: hasVideo,
        nextAvailable: Boolean(findNextButton()),
        updatedAt: Date.now(),
      };
      debug(`${state}: ${message}`);
    }

    function clickNext(reason: string, verified = false): CommandResult {
      const now = Date.now();
      if (!verified && lastActionAt !== null && now - lastActionAt < SKIP_COOLDOWN) {
        return { ok: false, error: 'Please wait a moment before skipping again.', status };
      }
      const button = findNextButton();
      if (!button) {
        return { ok: false, error: 'No unambiguous Next button was found.', status };
      }
      try {
        button.click();
        lastActionAt = now;
        if (session) session.skipIssued = true;
        setStatus('skipped', reason, status.country, status.videoDetected);
        debug('Clicked the site Next control.');
        return { ok: true, status };
      } catch {
        return { ok: false, error: 'The site did not accept the Next action.', status };
      }
    }

    function inspect() {
      if (stopped) return;
      const now = Date.now();
      if (now - lastCameraCheck >= 3000) {
        lastCameraCheck = now;
        void inspectCamera().then(result => {
          camera = result;
          status = { ...status, camera, updatedAt: Date.now() };
        }).catch(() => undefined);
      }

      try {
        updatePromotions(prefs.reducePromotions);
        const site = inspectOmeControl();
        const connection = scanOmeConnection();
        const remote = findRemoteVideo();
        const confirmed = site.mode === 'next' && Boolean(connection.result && connection.message);
        const hasVideo = Boolean(remote);

        // A confirmed OmeTV layout is handled exclusively through its system
        // connection notification. It doesn't depend on identifying the remote
        // video or reading a potentially unrelated country setting.
        if (site.present && site.mode !== 'next') {
          session = null;
          setStatus('waiting-video', 'Start a chat to receive the OmeTV connection message.', null, hasVideo);
          return;
        }

        if (site.present && !confirmed) {
          if (!connection.message) session = null;
          setStatus(
            connection.ambiguous ? 'ambiguous' : 'waiting-country',
            connection.ambiguous
              ? 'The connection label and flag disagree. Waiting safely.'
              : 'Waiting for OmeTV to announce the partner country.',
            null,
            hasVideo,
          );
          return;
        }

        if (!confirmed && !remote) {
          session = null;
          setStatus('waiting-video', 'Waiting for an identifiable remote session.', null, false);
          return;
        }

        const key = confirmed
          ? connectionSessionKey(connection.message!, connection.result!.code)
          : videoSessionKey(remote!);
        if (!session || session.key !== key) {
          session = {
            key,
            firstSeen: now,
            lastCountry: null,
            countrySince: now,
            skipIssued: false,
          };
          debug(confirmed ? 'A new OmeTV connection message was identified.' : 'A new video session was identified.');
        }

        const scan = confirmed
          ? { result: connection.result, ambiguous: false }
          : scanCountry(remote!);
        const result = scan.result;
        if (!result) {
          session.lastCountry = null;
          session.countrySince = now;
        } else if (session.lastCountry !== result.code) {
          session.lastCountry = result.code;
          session.countrySince = now;
        }

        if (!prefs.countryEnabled) {
          setStatus('paused', 'Country filter is disabled. Manual Skip remains available.', result, hasVideo);
          return;
        }

        if (!prefs.targetCountries.length) {
          setStatus('paused', 'Select at least one target country to enable automatic skipping.', result, hasVideo);
          return;
        }

        if (session.skipIssued) {
          setStatus('skipped', 'Skip sent. Waiting for the next connection.', result, hasVideo);
          return;
        }

        if (scan.ambiguous) {
          setStatus('ambiguous', 'Conflicting country labels — automatic skipping is paused.', null, hasVideo);
          return;
        }

        if (!result) {
          setStatus('waiting-country', 'No reliable country label yet. Waiting rather than guessing.', null, hasVideo);
          return;
        }

        // A fresh system message identifies a distinct match. Never delay it
        // because a previous partner was skipped. Keep the per-session latch.
        const settled = confirmed || (now-session.firstSeen >= SESSION_SETTLE &&
          now-session.countrySince >= COUNTRY_STABLE);
        if (!settled) {
          setStatus('matching', 'Checking that the country label is stable.', result, hasVideo);
          return;
        }

        if (prefs.targetCountries.includes(result.code)) {
          setStatus('accepted', `${countryName(result.code)} is a selected country.`, result, hasVideo);
          return;
        }

        setStatus('skip-pending', `${countryName(result.code)} is outside your selected countries.`, result, hasVideo);
        if (!confirmed || !site.button) {
          setStatus('skip-pending','Waiting for the enabled Next control and a verified country.',result,hasVideo);
          return;
        }
        const response = clickNext(`Next requested for ${countryName(result.code)}.`,true);
        if (!response.ok) {
          debug(response.error);
        }
      } catch (error) {
        if (prefs.debug) console.warn('[Country Guard] Inspection failed safely.', error);
        setStatus('ambiguous', 'Inspection could not be completed safely.', null, false);
      }
    }

    function scheduleInspect() {
      if (stopped || timer !== null) return;
      timer = setTimeout(() => {
        timer = null;
        inspect();
      }, 120);
    }

    function onPreferenceChange(
      changes: Record<string, { newValue?: unknown }>,
      area: string,
    ) {
      if (area !== 'local' || !changes[PREFS_KEY]) return;
      prefs = sanitizePreferences(changes[PREFS_KEY].newValue);
      debug('Preferences updated.');
      inspect();
    }

    function onMessage(message: unknown) {
      if (!message || typeof message !== 'object') return undefined;
      const command = message as Partial<PopupMessage>;
      if (command.type === 'GUARD_GET_STATUS') {
        return Promise.resolve({ ok: true, status } satisfies CommandResult);
      }
      if (command.type === 'GUARD_SKIP_NOW') {
        return Promise.resolve(clickNext('Manual Skip sent.'));
      }
      return undefined;
    }

    // Mutations catch changes to country labels, dynamic controls and videos.
    // The timer is also needed because MediaStream changes may not mutate DOM.
    const observer = new MutationObserver(records => {
      // Inspect a new notice or a re-enabled button in the same mutation cycle.
      const selector = '.connection-established-message, .start-button';
      const urgent = records.some(r =>
        (r.target instanceof Element && r.target.closest(selector)) ||
        Array.from(r.addedNodes).some(n => n instanceof Element &&
          (n.matches(selector) || n.querySelector(selector))));
      if (urgent) inspect();
      else scheduleInspect();
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class', 'src', 'alt', 'title', 'aria-label', 'aria-hidden',
        'data-country', 'data-country-code', 'data-region', 'data-region-code', 'data-tr',
        'disabled', 'aria-disabled'],
    });
    browser.storage.onChanged.addListener(onPreferenceChange);
    browser.runtime.onMessage.addListener(onMessage);
    const interval = setInterval(inspect, POLL_INTERVAL);

    // Media events complement the observer without hooking getUserMedia or WebRTC.
    document.addEventListener('playing', scheduleInspect, true);
    document.addEventListener('emptied', scheduleInspect, true);
    document.addEventListener('loadedmetadata', scheduleInspect, true);

    function cleanup() {
      if (stopped) return;
      stopped = true;
      observer.disconnect();
      clearInterval(interval);
      if (timer !== null) clearTimeout(timer);
      browser.storage.onChanged.removeListener(onPreferenceChange);
      browser.runtime.onMessage.removeListener(onMessage);
      document.removeEventListener('playing', scheduleInspect, true);
      document.removeEventListener('emptied', scheduleInspect, true);
      document.removeEventListener('loadedmetadata', scheduleInspect, true);
      updatePromotions(false);
    }
    window.addEventListener('pagehide', cleanup, { once: true });
    inspect();
  },
});
