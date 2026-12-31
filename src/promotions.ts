// A deliberately narrow cosmetic filter. It never removes navigation,
// video, forms, or interactive advert elements and does not intercept requests.
const FLAG = 'data-ome-guard-hidden';
const STYLE_ID = 'ome-guard-promotion-style';
const SELECTORS = [
  '[aria-label="advertisement" i]',
  '[aria-label="advertising" i]',
  '[aria-label="publicité" i]',
  '[data-ad-slot]',
  '[data-ad-container]',
  '.advertisement',
].join(',');

export function updatePromotions(enabled: boolean): void {
  if (!enabled) {
    document.getElementById(STYLE_ID)?.remove();
    document.querySelectorAll(`[${FLAG}]`).forEach(el => el.removeAttribute(FLAG));
    return;
  }
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `[${FLAG}="true"] { display: none !important; }`;
    (document.head ?? document.documentElement).append(style);
  }
  for (const el of document.querySelectorAll(SELECTORS)) {
    if (el.hasAttribute(FLAG)) continue;
    if (el.matches('button, a, form, input, video, [role="button"]')) continue;
    if (el.querySelector('button, a, form, input, video, [role="button"], iframe')) continue;
    if (el.closest('main video, [role="dialog"]')) continue;
    el.setAttribute(FLAG, 'true');
  }
}
