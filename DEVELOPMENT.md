# Development and architecture

For the 0.2.0 platform selector, local lists and storage changes, start with [ARCHITECTURE.md](ARCHITECTURE.md). This guide describes the original 0.1.6 match engine and the boundaries to preserve when extending it. Start with [README.md](README.md) for installation and user-facing behavior. [ARCHITECTURE.md](ARCHITECTURE.md) contains the original source map and additional review notes.

## Runtime architecture

The extension has two execution contexts: a React popup and a content script injected into the supported page's top-level frame at `document_idle`. WXT builds both for Chrome and Firefox using Manifest V3. There is no background worker, application server, remote database, or runtime geolocation service.

```mermaid
flowchart TD
    Popup[React settings popup] -->|Write preferences| Storage[Browser local extension storage]
    Storage -->|Change events| Content[Content script in each supported tab]
    Popup -->|Status and manual skip messages| Content
    Content -->|Status snapshot or action error| Popup
    Page[Host page DOM] -->|Connection notices and controls| Adapter[Site adapter and DOM helpers]
    Adapter -->|Evidence and eligible control| Content
    Content -->|Request Next| Page
```

The popup polls the active tab once per second while open. Closing it clears that refresh timer, but each loaded content script continues observing its page. Preferences are shared through local extension storage; session identity, action timestamps, and current status are separate in each tab and are not persisted.

## Important files

| File | Responsibility |
| --- | --- |
| `wxt.config.ts` | Enables React, defines storage and host permissions, and adds Firefox metadata. |
| `entrypoints/ome.content.ts` | Owns initialization, session state, inspection, skip decisions, browser messages, observers, timers, and cleanup. |
| `entrypoints/popup/App.tsx` | Implements the popup, country selection, settings writes, current-tab messaging, status refresh, and user feedback. |
| `entrypoints/popup/main.tsx` | Mounts the React application in StrictMode and imports styles. |
| `entrypoints/popup/index.html` | Supplies the popup document and React mount point. |
| `entrypoints/popup/style.css` | Includes Tailwind layers and sets popup dimensions, base appearance, and focus styles. |
| `src/types.ts` | Defines preferences, country evidence, camera and match states, status snapshots, messages, and command results. |
| `src/preferences.ts` | Supplies defaults, sanitizes values, and reads or writes local extension storage. |
| `src/countries.ts` | Provides 249 codes, country names, localized label recognition, flag parsing, and popup search. |
| `src/ome-adapter.ts` | Encapsulates the host's system notice and Start/Next markup and assigns connection identities. |
| `src/dom.ts` | Identifies visible videos, scores fallback country evidence, finds eligible Next controls, and tracks video/stream identities. |
| `src/camera.ts` | Reports local preview and browser permission state without requesting another media stream. |
| `src/promotions.ts` | Applies reversible CSS hiding to narrowly defined, non-interactive promotional elements. |
| `tests/countries.test.mjs` | Tests country coverage, localized labels, flag formats, false positives, and search. |
| `tests/ome-adapter.test.mjs` | Tests system notices, country conflicts, Start/Next distinction, disabled or duplicate controls, and session keys. |
| `scripts/prepare-prebuilt.mjs` | Verifies generated packages and copies both targets into installation folders. |
| `scripts/verify-skip.cjs` | Exercises the compiled content script in a simulated browser page with mocked extension APIs. |
| `package.json` / `package-lock.json` | Define scripts and dependency requirements, with a locked dependency tree for reproducible installation. |
| `tsconfig.json` | Extends WXT types and enables strict checking, checked indexing, and React JSX. |
| `tailwind.config.ts` / `postcss.config.cjs` | Configure style discovery, colors, Tailwind, and Autoprefixer. |

Hostnames, selectors, storage identifiers, and browser identifiers in the source are functional integration details. Changing a repository title or documentation does not require changing them.

## Country evidence and the automatic filter

### Authoritative connection path

`scanOmeConnection()` reads the last element matching `.chat__messages .message.system.connection-established-message`. It requires a `.message-bubble` containing `[data-tr="connection"]`, then extracts valid ISO codes from `.tr-country[data-tr]`.

Exactly one distinct valid country code must remain. Recognized `flags-XX` classes on `.message-flag` elements must agree with that code. Multiple country codes or a conflicting recognized flag produce ambiguous evidence. A country picker, ordinary chat message, or arbitrary paragraph cannot authorize an automatic skip.

`inspectOmeControl()` examines `.buttons__button.start-button`. The same control can represent Start or Next, so the adapter checks its translation marker. Exactly one control must contain `[data-tr="next"]`. A disabled class, `disabled` attribute, or `aria-disabled="true"` prevents it from being returned as clickable. `findNextButton()` additionally checks visibility and respects the known control's state.

The decision loop treats a connection as confirmed when the control is in Next mode and the adapter supplies both a notice element and country evidence. Confirmation does not require a detected remote video. A disabled Next control can still indicate a confirmed session, but cannot authorize a click until enabled.

### Session identity and decisions

`connectionSessionKey()` combines a WeakMap-assigned notice-node identity with the country code. Distinct notices for the same country therefore become distinct sessions. Each session stores its first-seen time, last country, country-stability time, and `skipIssued` latch.

The main inspection flow is:

1. Refresh cosmetic filtering and inspect controls, country evidence, and video presence.
2. If a known control is in Start or unknown mode, clear the session and wait. If a known Next layout lacks confirmed evidence, report waiting or ambiguity.
3. Establish or retain the session from the confirmed notice, or from the fallback video identity.
4. Update country-stability tracking. Pause if filtering is off or the target list is empty.
5. If a skip was already issued for this session, wait for the next connection. Otherwise reject ambiguity or missing evidence.
6. Accept a selected country once the evidence meets the applicable timing requirements.
7. For an outside country, request Next only with confirmed system evidence and an eligible control. Set the latch after `button.click()` succeeds.

For example, with only `BR` selected, a confirmed `FR` notice requests Next. A later distinct `FR` notice is eligible again. A `BR` notice is accepted. Repeated inspection of the same already-skipped notice does not send another automatic click.

`skipped` means the click call returned without throwing. It does not acknowledge server-side acceptance or prove that the remote connection ended.

### Generic fallback

When the known control layout is absent, `src/dom.ts` can identify a live remote video and rank nearby country metadata. It excludes local previews, settings, selectors, and weak or conflicting labels. Country scanning is bounded to 400 candidate elements. Video identity incorporates element, stream, and track information without recording or analyzing frames.

Fallback evidence must remain stable for 650 ms and its session must be at least 1,100 ms old before comparison proceeds. Even then, fallback evidence alone cannot trigger automatic Next: an outside country remains `skip-pending`. Keep this distinction when adding selectors or new site adapters.

## Timing and lifecycle

| Mechanism | Current behavior |
| --- | --- |
| Important DOM changes | Inspect immediately for connection-notice and Start/Next mutations. |
| Other observed changes | Coalesce through a 120 ms timer. |
| Periodic inspection | Run every 250 ms to catch changes not represented by DOM mutations. |
| Media events | Schedule inspection for `playing`, `emptied`, and `loadedmetadata`. |
| Camera inspection | Attempt at most once every 3 seconds. |
| Popup status refresh | Request the active tab's status every 1 second while mounted. |
| Manual skip cooldown | Require 2,400 ms since the last successful skip, including an automatic one. |
| Confirmed automatic skip | Bypass settling delays and the manual cooldown; retain the per-session latch. |

On `pagehide`, cleanup disconnects the observer, clears timers, unregisters storage/runtime/media listeners, and restores hidden promotional elements. New listeners and timers should have corresponding cleanup. The present code does not explicitly restart itself on `pageshow`; consider back-forward cache behavior when changing lifecycle handling.

## Preferences and messaging

The persisted key is `ometvGuardPreferences` in `browser.storage.local`.

| Preference | Default | Meaning |
| --- | --- | --- |
| `countryEnabled` | `false` | Enables automatic country comparison and skipping. |
| `targetCountries` | `['BR']` | Countries to retain; an empty list pauses automatic skipping. |
| `debug` | `false` | Enables page-console decision output and popup detection details. |
| `reducePromotions` | `false` | Enables the narrow cosmetic filter. |

Sanitization uppercases valid country strings, removes duplicates and invalid codes, and treats only the explicit boolean `true` as enabled. Missing or non-array country data uses the default selection. An explicitly empty array stays empty.

The popup updates its local React state and writes preferences to storage. Storage change events notify content scripts and trigger inspection immediately. Country-only shortcuts replace the full list and enable filtering together. The popup's `preferenceRef` makes successive handlers read the latest selection without relying on a previous render's state.

`GUARD_GET_STATUS` returns the current snapshot. `GUARD_SKIP_NOW` invokes the manual click path. `CommandResult` distinguishes successful responses from errors and includes status in either case. Manual Skip does not require country filtering to be enabled, but still requires an eligible Next control and satisfies the cooldown.

`StatusSnapshot` carries match state, explanatory text, country evidence, camera state, last action time, video detection, Next availability, and update time. Camera permission being `granted` is intentionally distinct from an `active` local preview.

## Technical choices and boundaries

- **WXT and Manifest V3:** one source tree produces browser-specific manifests and bundles. Firefox receives its Gecko identifier and compatibility metadata from configuration.
- **TypeScript contracts:** shared types keep popup messages, preferences, and status aligned. Runtime sanitization remains necessary because persisted values are untrusted input.
- **React popup:** hooks manage settings and status; Tailwind provides styling with small global CSS rules for dimensions and focus visibility.
- **Built-in internationalization:** `Intl.DisplayNames` supplies names and recognition across configured locales without a runtime country lookup API. Popup search uses English names and country codes; label recognition supports additional localized names and aliases.
- **DOM-based country confirmation:** explicit system metadata is preferred over arbitrary text, user settings, IP inference, or video analysis.
- **Local state:** preferences stay in extension-local storage and each tab manages its own session. There is no cross-tab lock coordinating skip actions.
- **Media ownership stays with the website:** camera inspection observes existing state; it does not call `getUserMedia`, replace tracks, or intercept WebRTC.
- **Reversible cosmetic changes:** promotional elements are marked and hidden by CSS, then restored when disabled or cleaned up. Interactive descendants cause a container to be excluded.

## Build and verification workflow

Use the commands in [README.md](README.md) from the repository root. `npm ci` uses the lockfile and runs `wxt prepare` through `postinstall`. The TypeScript configuration depends on the generated `.wxt/` directory.

`npm run build` builds Chrome and Firefox, then runs `prepare-prebuilt.mjs`. The script validates Manifest V3 metadata, popup and content-script references, and browser-specific manifest differences before creating installation copies. `--verify-only`, exposed as `npm run verify:prebuilt`, checks existing copies without replacing them.

Single-browser build commands write to `.output/` only. After changing code, run the full build before testing installation copies under `prebuilt/`. Generated files, dependency directories, and logs remain ignored by Git; edit the source rather than bundled output.

The original subset contains 15 tests: five country utility tests and ten adapter tests. It uses Node's test runner, direct TypeScript imports, and linkedom HTML fixtures. These tests cover parsing and control selection, not all popup interactions or real browser media behavior.

The optional `scripts/verify-skip.cjs` test requires Playwright Core to be resolvable separately and `CHROMIUM_PATH` to identify a Chromium executable. Playwright Core is not a declared project dependency. After building, run:

```sh
node scripts/verify-skip.cjs
```

The simulation routes the supported page URL to a local HTML fixture, mocks extension storage and messaging events, changes country preferences, verifies click order and disabled-control recovery, and checks that three media API references stay unchanged. It does not start a real chat or establish live-site compatibility.

## Adding features

For a new preference, extend `Preferences`, add its default and sanitization in `src/preferences.ts`, expose the setting in the popup, and consume it in the appropriate runtime module. Decide how existing stored objects should behave when the field is absent.

For new country evidence or a changed page layout, update adapter fixtures first. Cover missing notices, multiple codes, flag conflicts, disabled controls, duplicate Next controls, and repeated connections from the same country. Preserve the rule that generic fallback labels alone do not authorize automatic skips. If selectors change, review both adapter selectors and the content script's urgent mutation selectors.

For a popup command, update `PopupMessage`, add the runtime handler, and preserve the `CommandResult` response shape. Account for an active tab without a content script, a page reload, and errors when sending messages.

For another supported website, design an explicit adapter interface and update host permissions and entrypoint matches together. The current modules are coupled to a particular DOM; adding a hostname alone is insufficient.

Useful manual checks include defaults on a fresh install, shortcut replacement versus multi-select, clearing the selection, disabling filtering, a disconnected popup, two successive notices from the same country, conflicting flags, disabled Next becoming enabled, and settings updates across multiple tabs. Confirm Chrome and Firefox separately.

## Known maintenance edges

Session identity depends on notice-node identity and country code. Replacing a notice for an existing connection can appear to be a new session; reusing the same node and code for another connection can appear unchanged. Reproduce such cases with minimal DOM fixtures before changing the latch rules.

Page markup and browser permission-query support can vary. The camera helper can return `unknown` when the permission API is unsupported. Inspecting the actual DOM and logging source evidence is more useful than weakening country-confirmation checks.

Keep fixtures free of private chat text and recordings. Tests, type checks, and package verification provide distinct evidence; a successful build alone does not establish correct live filtering.
