# Architecture and code review guide

## Complete source tree

Each link opens the file in GitHub. Folder indentation shows the actual layout.

- **Repository root**
  - [README.md](README.md) explains scope, building and installation.
  - [ARCHITECTURE.md](ARCHITECTURE.md) maps the source and traces a match.
  - [INSTALL.fr.md](INSTALL.fr.md) preserves the original French README. Build first to create its referenced folders.
  - [CHANGELOG.md](CHANGELOG.md) records the return to the 0.1.2 base and the 0.1.6 shortcuts and skip behavior.
  - [.gitignore](.gitignore) excludes dependencies, generated files, build copies and logs.
  - [package.json](package.json) defines the version, dependencies and npm commands.
  - [package-lock.json](package-lock.json) pins the dependency tree for npm ci. Skip this file when studying match logic.
  - [wxt.config.ts](wxt.config.ts) enables React, declares storage and both OmeTV hosts, and sets Firefox-specific metadata including minimum version 121.
  - [tsconfig.json](tsconfig.json) extends WXT's generated settings with strict types, checked indexing and React JSX.
  - [tailwind.config.ts](tailwind.config.ts) defines source paths and the ink, accent and mist colors.
  - [postcss.config.cjs](postcss.config.cjs) runs Tailwind and Autoprefixer on styles.
  - **entrypoints/**
    - [ome.content.ts](entrypoints/ome.content.ts) runs in the main OmeTV page at document_idle. Owns the match, timers, messages, decisions and clicks.
    - **popup/**
      - [index.html](entrypoints/popup/index.html) supplies the popup document and React mount point.
      - [main.tsx](entrypoints/popup/main.tsx) imports CSS and mounts App in React StrictMode.
      - [App.tsx](entrypoints/popup/App.tsx) renders switches, country search, shortcuts, status, camera guidance and manual Skip. Saves changes and messages the active tab.
      - [style.css](entrypoints/popup/style.css) sets popup styles and includes Tailwind layers.
  - **src/**
    - [types.ts](src/types.ts) defines Preferences, CountryResult, CameraState, MatchState, StatusSnapshot, PopupMessage and CommandResult. These types describe data exchanged between modules.
    - [preferences.ts](src/preferences.ts) reads and writes local storage. It uppercases, validates and deduplicates codes and accepts only explicit true values for switches.
    - [countries.ts](src/countries.ts) provides country codes, localized names, search, emoji and flag asset parsing. It has no network dependency.
    - [ome-adapter.ts](src/ome-adapter.ts) understands OmeTV's specific HTML. It reads a connection notice, checks flags, distinguishes Start from Next and assigns session keys.
    - [dom.ts](src/dom.ts) checks visibility, identifies video elements, ranks fallback country labels and controls, and tracks video and stream identities.
    - [camera.ts](src/camera.ts) checks the local preview and browser permission state without requesting another stream. A granted permission alone does not establish that video is active.
    - [promotions.ts](src/promotions.ts) optionally hides marked promotional containers with CSS. It skips interactive content and removes its markings when disabled.
  - **tests/**
    - [countries.test.mjs](tests/countries.test.mjs) contains five tests for code coverage, localized labels, flags, invalid text and search.
    - [ome-adapter.test.mjs](tests/ome-adapter.test.mjs) contains ten tests using linkedom HTML fixtures for notices, conflicting labels, controls and session identity.
  - **scripts/**
    - [prepare-prebuilt.mjs](scripts/prepare-prebuilt.mjs) checks manifests and linked files, then copies each WXT output into prebuilt. The --verify-only option checks existing copies without replacing them.
    - [verify-skip.cjs](scripts/verify-skip.cjs) runs the compiled Chrome script against a simulated page, changes the allowed country, counts clicks and checks that three media API references stay unchanged.

## How the two running parts communicate

```mermaid
flowchart TD
    P[React popup] -->|Save preferences| S[Local extension storage]
    S -->|Change event| C[Content script in each OmeTV tab]
    P -->|Status or manual Skip| C
    C -->|Snapshot or error| P
    C -->|Read notice and control| D[OmeTV page]
    C -->|Click Next when eligible| D
```

Closing the popup stops its one-second status refresh. Filtering continues in each loaded tab. Preferences are shared under the key ometvGuardPreferences. Each tab keeps its own session and last action time in memory. There is no background worker, application server or remote database in this release.

## Trace one match from Brazil only to a French connection

1. App.tsx calls change with countryEnabled set to true and targetCountries set to ["BR"]. The shortcut replaces previous countries. Preferences also include debug and reducePromotions, both off by default.
2. writePreferences saves the sanitized object. onPreferenceChange in ome.content.ts reloads the value from the change event and calls inspect immediately.
3. inspectOmeControl looks for .buttons__button.start-button. Exactly one control must contain a Next marker. A disabled control cannot be clicked.
4. scanOmeConnection takes the last matching system notice in the chat. It checks the connection marker and reads the country from .tr-country[data-tr]. FR is accepted as evidence if no recognized flag contradicts it. The country picker and ordinary chat text cannot authorize a skip.
5. connectionSessionKey combines the message element's identity with FR. A WeakMap assigns a number to that element. Two distinct French notices therefore represent two sessions.
6. inspect compares FR with BR. If Next is available, clickNext requests a click and marks skipIssued for this session. A later inspection of the same session will not automatically click again. A new BR notice produces accepted and no click.
7. The popup requests GUARD_GET_STATUS and receives a snapshot. GUARD_SKIP_NOW requests a manual click. The manual path can work while filtering is paused.

## Timing, states and failure cases

| Situation | State or effect |
| --- | --- |
| Start control or no usable session | waiting-video |
| Missing country or conflicting evidence | waiting-country or ambiguous |
| Filter off or empty list after session detection | paused |
| Fallback video evidence is still settling | matching |
| Selected country | accepted |
| Outside list but missing confirmation or enabled control | skip-pending |
| Click issued | skipped |

The observer immediately checks important connection and control mutations. Other changes share a 120 ms timer. A 250 ms poll catches missed changes. Camera checks run at most once every three seconds. On pagehide the script disconnects observers, clears timers, unregisters listeners and restores hidden promotions.

The generic video fallback waits for a session age of 1,100 ms and a stable country for 650 ms. It may show a country but cannot authorize automatic Next. Confirmed system notices bypass both delays. Manual Skip checks for 2,400 ms since the last successful click, including automatic clicks. A new confirmed automatic skip bypasses that cooldown.

## What to inspect if a match behaves unexpectedly

- **Correct country, no click.** Check the target list, enabled switch, confirmation and disabled button. A fallback label alone leaves an outside country pending.
- **Repeated or missed clicks.** Session identity depends on the message node. Replacing a notice for the same person can look like a new match. Reusing the same node and code can look like the previous match. These are potential edge cases to test.
- **Skipped but still connected.** The status records that button.click() returned without throwing. It does not confirm the remote session ended.
- **Page changes after an OmeTV update.** Check the selectors in ome-adapter.ts and the urgent observer selectors in ome.content.ts. Update fixtures before changing the decision rules.

## What WXT generates

npm ci runs wxt prepare to create .wxt type definitions. npm run build produces .output/chrome-mv3 and .output/firefox-mv3 and refreshes the corresponding prebuilt folders. Each release folder contains five files.

| Generated path | Source and purpose |
| --- | --- |
| manifest.json | WXT config, package version and entrypoint declarations tell the browser what to load. |
| popup.html | Processed popup HTML references the generated CSS and JavaScript. |
| assets/popup-[hash].css | Compiled popup styles. |
| chunks/popup-[hash].js | Bundled React UI, dependencies and imported helpers. |
| content-scripts/ome.js | Bundled content script and its imported helpers. |

The hash may change after a build. Edit the linked source files above and rebuild. The two original 0.1.6 packages differ only in manifest.json, which contains additional Firefox metadata in the Firefox build.
