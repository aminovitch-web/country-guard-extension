import { isCountryCode } from './countries.ts';
import type { CountryResult } from './types';

const CONNECTION_SELECTOR = '.chat__messages .message.system.connection-established-message';
const CONTROL_SELECTOR = '.buttons__button.start-button';

export interface ConnectionScan {
  result: CountryResult | null;
  message: Element | null;
  ambiguous: boolean;
}

export interface OmeControl {
  present: boolean;
  mode: 'next' | 'start' | 'unknown';
  button: HTMLElement | null;
}

// Adapted to the actual DOM captured from the user's OmeTV session.
// The system message—not the user's country-picker control—is authoritative.
export function scanOmeConnection(root: ParentNode = document): ConnectionScan {
  const messages = Array.from(root.querySelectorAll(CONNECTION_SELECTOR));
  const message = messages.at(-1) ?? null;
  if (!message) return { result: null, message: null, ambiguous: false };

  const bubble = message.querySelector('.message-bubble');
  if (!bubble?.querySelector('[data-tr="connection"]')) {
    return { result: null, message, ambiguous: false };
  }

  const countryLabels = Array.from(bubble.querySelectorAll('.tr-country[data-tr]'));
  const codes = [...new Set(countryLabels.map(label =>
    (label.getAttribute('data-tr') ?? '').trim().toUpperCase(),
  ).filter(isCountryCode))];

  if (codes.length !== 1) {
    return { result: null, message, ambiguous: codes.length > 1 };
  }

  const code = codes[0]!;
  // The actual DOM includes flags-BR/flags-FR/etc. If present, corroborate
  // the explicit data-tr value; never infer country from arbitrary chat text.
  const flags = Array.from(bubble.querySelectorAll('.message-flag'));
  const flagCodes = [...new Set(flags.flatMap(flag =>
    Array.from(flag.classList)
      .map(value => value.match(/^flags-([a-z]{2})$/i)?.[1]?.toUpperCase())
      .filter((value): value is string => Boolean(value && isCountryCode(value))),
  ))];
  if (flagCodes.some(flag => flag !== code)) {
    return { result: null, message, ambiguous: true };
  }

  return {
    message,
    ambiguous: false,
    result: { code, score: 100, source: 'OmeTV connection message (data-tr)' },
  };
}

export function inspectOmeControl(root: ParentNode = document): OmeControl {
  const controls = Array.from(root.querySelectorAll<HTMLElement>(CONTROL_SELECTOR));
  if (!controls.length) return { present: false, mode: 'unknown', button: null };

  // The same element is Start before a connection and Next during a match.
  // Never click the start version or a disabled transition-state control.
  const next = controls.filter(el => el.querySelector('[data-tr="next"]'));
  if (next.length !== 1) {
    return {
      present: true,
      mode: next.length === 0 && controls.some(el => el.querySelector('[data-tr="start"]'))
        ? 'start' : 'unknown',
      button: null,
    };
  }
  const button = next[0]!;
  const disabled = button.classList.contains('disabled') ||
    button.hasAttribute('disabled') || button.getAttribute('aria-disabled') === 'true';
  return { present: true, mode: 'next', button: disabled ? null : button };
}

const messageIds = new WeakMap<Element, number>();
let nextMessageId = 1;

export function connectionSessionKey(message: Element, code: string): string {
  if (!messageIds.has(message)) messageIds.set(message, nextMessageId++);
  return `connection:${messageIds.get(message)}:${code}`;
}
