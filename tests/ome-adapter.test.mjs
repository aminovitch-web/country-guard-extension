import assert from 'node:assert/strict';
import test from 'node:test';
import { parseHTML } from 'linkedom';
import { scanOmeConnection, inspectOmeControl, connectionSessionKey } from '../src/ome-adapter.ts';

// Minimal fixtures reproduce the actual OmeTV DOM structure supplied by
// the user, without storing or testing any video or private chat messages.
const message = (code, country, flag = code) =>
  `<div class="message system connection-established-message">
    <div class="message-avatar"><img class="logo" alt="OmeTV logo"></div>
    <div class="message-bubble">
      <span class="tr" data-tr="connection" data-tr-id="1249">Connexion établie</span><br>
      <i class="flag message-flag flags-${flag}"></i>
      <span class="tr-country" data-tr="${code}">${country}</span>
      <span class="dot">.</span>
      <a class="message-report-link tr" data-tr="report">Signaler un abus</a>
    </div>
  </div>`;

const controls = (mode = 'next', disabled = false) =>
  `<div class="buttons__button start-button${disabled ? ' disabled' : ''}">
    <div class="btn btn-main"><div class="btn__bg">
      <span class="tr" data-tr="${mode}">${mode === 'next' ? 'Suivant' : 'Démarrer'}</span>
    </div></div>
  </div>`;

const fixture = (messages, control = controls()) => parseHTML(
  `<html><body>${control}<div class="chat__messages">${messages}</div></body></html>`,
).document;

test('reads partner country from the actual connection message: BR', () => {
  const result = scanOmeConnection(fixture(message('BR', 'Brésil')));
  assert.equal(result.result?.code, 'BR');
  assert.equal(result.ambiguous, false);
});

test('recognizes France and Trinidad and Tobago from captured ISO labels', () => {
  for (const [code, name] of [['FR', 'France'], ['TT', 'Trinité-et-Tobago']]) {
    assert.equal(scanOmeConnection(fixture(message(code, name))).result?.code, code);
  }
});

test('uses the latest connection message, not old chat history', () => {
  const result = scanOmeConnection(fixture(message('FR', 'France') + message('BR', 'Brésil')));
  assert.equal(result.result?.code, 'BR');
});

test('does not use a country selector or normal chat as partner country', () => {
  const doc = fixture('<div class="message"><span class="tr-country" data-tr="BR">Brazil</span></div>');
  assert.equal(scanOmeConnection(doc).result, null);
});

test('rejects mismatched country flag and translation code', () => {
  const result = scanOmeConnection(fixture(message('BR', 'Brésil', 'FR')));
  assert.equal(result.result, null);
  assert.equal(result.ambiguous, true);
});

test('identifies the real custom Next control and does not choose its child', () => {
  const doc = fixture(message('BR', 'Brésil'));
  const control = inspectOmeControl(doc);
  assert.equal(control.mode, 'next');
  assert.equal(control.button?.classList.contains('start-button'), true);
});

test('refuses to click the Next control while disabled', () => {
  assert.equal(inspectOmeControl(fixture('', controls('next', true))).button, null);
});

test('never treats the Démarrer control as Next', () => {
  const control = inspectOmeControl(fixture('', controls('start')));
  assert.equal(control.mode, 'start');
  assert.equal(control.button, null);
});

test('refuses ambiguous duplicate Next controls', () => {
  assert.equal(inspectOmeControl(fixture('', controls() + controls())).button, null);
});

test('each new connection node produces a new session key even for same country', () => {
  const doc = fixture(message('BR', 'Brésil') + message('BR', 'Brésil'));
  const [first, second] = doc.querySelectorAll('.connection-established-message');
  assert.notEqual(connectionSessionKey(first, 'BR'), connectionSessionKey(second, 'BR'));
  assert.equal(connectionSessionKey(second, 'BR'), connectionSessionKey(second, 'BR'));
});
