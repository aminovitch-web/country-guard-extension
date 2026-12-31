# Country Guard

**Local country filtering and manual match controls for browser-based video chat.**

Country Guard is a Manifest V3 extension for Chrome and Firefox. Choose the countries you want to connect with in a compact settings popup. When the supported site announces a partner country outside that selection, the extension requests the site's Next action automatically.

## Version 0.2.0

Open the toolbar popup on the desired tab. **Platform** selects the settings to view. The popup checks the tab URL on opening using temporary activeTab access. Changing the selection never navigates the tab.

- **Original platform** supports all match actions described below. Its hosts are listed in [wxt.config.ts](wxt.config.ts).
- **Chatroulette** supports local planning only. On the /app page, the popup recognizes the tab. Search, select and clear countries or languages, choose a local gender preference and enable debug mode to inspect saved counts. All three automatic filters are disabled. The extension has no partner data, sends no commands and does not apply selections to the site. Session status remains unknown. See [feasibility](FEASIBILITY.md).

## Install a packaged build

Extract the Chrome or Firefox 0.2.0 ZIP into a permanent folder. Follow the browser steps below using the extracted folder for Chrome or its manifest.json for Firefox. To build locally, extract the source ZIP and run the build commands from the folder containing package.json.

## Original platform features

- **Country filtering with auto-skip.** Keep connections from selected countries and request Next for confirmed connections outside the selection.
- **Searchable country selection.** Choose multiple countries from 249 ISO country and territory codes, search by English name or code, and remove selections with a click.
- **Quick presets.** Brazil only, Spain only, and Colombia only replace the selection and enable filtering immediately.
- **Settings popup.** See the detected country, match status, available controls, and camera guidance. Status refreshes every second while the popup is open.
- **Manual Skip.** Request the next partner directly from the popup, including while automatic filtering is disabled.
- **Persistent local settings.** Country selection, filtering, debug logging, and promotional-clutter preferences are saved in the browser's extension storage.
- **Conservative detection.** Missing or contradictory country evidence does not authorize an automatic skip. A per-connection latch prevents repeated automatic clicks for the same detected session.
- **Optional cosmetic cleanup.** Hide explicitly marked, non-interactive promotional containers. This is a narrow cosmetic feature rather than a network request blocker.
- **Optional debug output.** Inspect decision messages and country-detection details when troubleshooting.

## How filtering works on the original platform

1. The content script watches the supported page for a system connection notice and the Next control.
2. It extracts the partner's country code from the latest notice and checks any recognized flag for conflicting evidence.
3. If filtering is enabled and at least one country is selected, it compares that code with your selection.
4. A selected country is accepted. A confirmed country outside the list triggers Next only when an eligible control is available.

Country settings on the website itself remain independent of the extension's selection. Closing the popup does not stop filtering in already loaded supported tabs.

**Timing matters:** a connection can begin before its country is announced. The other person may see and hear you before the extension requests Next. Country Guard does not hide outgoing media or guarantee that a connection is blocked before it starts.

## Install from source

### Prerequisites

- Node.js 24 and npm, as specified by the project's existing development instructions. The tests import TypeScript directly and need a Node version with native TypeScript support.
- Git, or an extracted copy of the repository downloaded as a ZIP.
- Chrome, or Firefox meeting the manifest's minimum version of 121.

### Build

Use the 0.2.0 source archive. Install the locked dependencies, run the checks, and build both browser targets:

```sh
npm ci
npm test
npm run check
npm run build
npm run verify:prebuilt
```

`npm run build` generates `.output/` bundles and creates verified installation copies under `prebuilt/`. These generated folders are intentionally excluded from Git.

### Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Select **Load unpacked**.
4. Choose the generated `prebuilt/chrome-mv3/` directory, which contains `manifest.json`.
5. Pin the extension if desired, then open or reload the supported website.

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Select **Load Temporary Add-on**.
3. Select `prebuilt/firefox-mv3/manifest.json`.
4. Open or reload the supported website.

This temporary installation is intended for local use and testing and must be loaded again after restarting Firefox. The repository does not include a signed store package.

## Use the original platform filter

1. Open the supported website in the active tab and start a chat using the site's controls.
2. Open the extension popup. Initially, **Brazil is selected and Country filter is off**.
3. Search for countries and select the ones you want to keep. Turn **Country filter** on, or use one of the country-only shortcuts.
4. Watch **Current match** for country and decision status. The extension waits when country evidence is missing or conflicting.
5. Use **Skip now** for a manual action when an enabled Next control is available. Manual requests have a 2.4-second cooldown after the last successful skip.
6. Turn **Country filter** off to pause automatic skipping. Clearing all countries also prevents automatic skipping.

The **Camera** panel reports detected preview or permission information; it does not enable your camera. Use the website and browser permission controls to manage camera and microphone access.

Enable **Reduce promotional clutter** for the optional cosmetic filter. Enable **Debug logs** to see decision messages in the supported page's developer console and detection details in the popup.

## Technical stack

| Layer | Technology |
| --- | --- |
| Extension platform | Manifest V3, browser storage and tab messaging APIs |
| Build tooling | WXT 0.20.x with its React module |
| Application logic | TypeScript with strict checking and checked indexed access |
| Popup UI | React 18, React DOM, HTML |
| Styling | Tailwind CSS 3, PostCSS, Autoprefixer |
| Country data | ISO alpha-2 codes and built-in `Intl.DisplayNames` |
| Automated tests | Node.js test runner and linkedom DOM fixtures |
| Optional browser simulation | Separate Playwright Core installation and Chromium |

The extension has a popup and a content script, with no background worker or application backend in this version. Runtime preferences are stored locally. The extension code does not perform IP geolocation, record media, inspect video frames, or send analytics; the host website has its own independent network and media behavior.

## Development commands

| Command | Purpose |
| --- | --- |
| `npm ci` | Install the locked dependency tree and prepare WXT types |
| `npm run dev:chrome` | Start the Chrome development workflow |
| `npm run dev:firefox` | Start the Firefox development workflow |
| `npm run dev` | Start the default Firefox development workflow |
| `npm test` | Run country parsing and site-adapter tests |
| `npm run test:country` | Run only the country utility tests |
| `npm run check` | Prepare WXT and run TypeScript checks |
| `npm run build` | Build both targets and refresh verified installation folders |
| `npm run build:chrome` / `npm run build:firefox` | Build one target into `.output/` |
| `npm run verify:prebuilt` | Verify existing installation copies without rebuilding |
| `npm run zip:chrome` / `npm run zip:firefox` | Create the corresponding WXT ZIP package |

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Popup cannot connect | Keep the supported website in the active tab and reload it after installing or reloading the extension. |
| No automatic skip | Enable filtering, select at least one country, and wait for a confirmed connection notice and enabled Next control. |
| Waiting or ambiguous status | The page has not supplied usable evidence, or its labels disagree. Check debug output before changing detection rules. |
| Manual Skip unavailable | Start a chat, check whether Next is enabled, and allow the manual cooldown to finish. |
| Camera permitted but no picture | Permission alone does not mean a stream is active. Check the website's camera controls and preview. |
| Build output missing | Run the full `npm run build`; single-target build commands do not refresh `prebuilt/`. |
| Behavior changes after a website update | Page markup may have changed. Review the adapter and decision-loop guidance in the developer documentation. |

A successful click request does not prove that the remote session ended. Tests use controlled fixtures and simulations; compatibility with a changing live website requires browser verification.

## Documentation and contributions

See the [test report](TEST-REPORT.md) for coverage and limitations. Read [DEVELOPMENT.md](DEVELOPMENT.md) for architecture, the country-filter decision process, timing rules, testing, and guidance for adding features. The existing [architecture and file guide](ARCHITECTURE.md), [French installation notes](INSTALL.fr.md), and [changelog](CHANGELOG.md) provide additional project context.

For a contribution, describe the behavior being changed, add focused fixtures where appropriate, and run the test, type-check, build, and package-verification commands before opening a pull request. Avoid including private chat content or recordings in bug reports.
