import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, resolve, dirname, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const targets = ['chrome-mv3', 'firefox-mv3'];

function requireFile(directory, relativePath) {
  const fullPath = resolve(directory, relativePath);
  const relativeFile = relative(directory, fullPath);
  if (relativeFile === '..' || relativeFile.startsWith('..' + sep) || isAbsolute(relativeFile)) {
    throw new Error(`Invalid reference outside extension: ${relativePath}`);
  }
  if (!existsSync(fullPath) || !statSync(fullPath).isFile()) {
    throw new Error(`Missing referenced extension file: ${fullPath}`);
  }
}

function verify(directory, target) {
  requireFile(directory, 'manifest.json');
  const manifest = JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8'));
  if (manifest.manifest_version !== 3) throw new Error(`${target}: Expected Manifest V3`);
  if (!manifest.name || !manifest.version || !manifest.action?.default_popup) {
    throw new Error(`${target}: Missing manifest metadata or popup`);
  }
  if (target === 'firefox-mv3' && !manifest.browser_specific_settings?.gecko?.id) {
    throw new Error('Firefox manifest is missing Gecko ID');
  }
  if (target === 'chrome-mv3' && manifest.browser_specific_settings) {
    throw new Error('Chrome manifest contains Firefox-only configuration');
  }

  requireFile(directory, manifest.action.default_popup);
  if (!manifest.content_scripts?.length) throw new Error(`${target}: No content script`);
  for (const script of manifest.content_scripts) {
    for (const file of [...(script.js ?? []), ...(script.css ?? [])]) requireFile(directory, file);
  }
  const popup = readFileSync(join(directory, manifest.action.default_popup), 'utf8');
  for (const match of popup.matchAll(/(?:src|href)=(["'])(.*?)\1/g)) {
    const value = match[2];
    if (/^(?:https?:|data:|#)/.test(value)) continue;
    // WXT outputs extension-root-relative or popup-relative paths.
    requireFile(directory, value.replace(/^\//, ''));
  }
  console.log(`✔ ${target}: valid MV3 manifest, popup and referenced files`);
}

for (const target of targets) {
  const source = join(root, '.output', target);
  const destination = join(root, 'prebuilt', target);
  if (!process.argv.includes('--verify-only')) {
    verify(source, target);
    rmSync(destination, { recursive: true, force: true });
    mkdirSync(dirname(destination), { recursive: true });
    cpSync(source, destination, { recursive: true });
  }
  verify(destination, target);
}
