import TRANSLATIONS from './locales.json';

export const SUPPORTED_LANGS = ['de', 'en', 'fr'];

let currentLang = 'de';
try {
  const saved = localStorage.getItem('spile_auto_lang');
  if (SUPPORTED_LANGS.includes(saved)) currentLang = saved;
} catch {
  // ignore
}

const listeners = [];

export function getLang() {
  return currentLang;
}

export function setLang(lang) {
  if (!SUPPORTED_LANGS.includes(lang)) return;
  currentLang = lang;
  try {
    localStorage.setItem('spile_auto_lang', lang);
  } catch {
    // ignore
  }
  for (const fn of listeners) fn(lang);
}

export function cycleLang() {
  const idx = SUPPORTED_LANGS.indexOf(currentLang);
  setLang(SUPPORTED_LANGS[(idx + 1) % SUPPORTED_LANGS.length]);
}

export function onLangChange(fn) {
  listeners.push(fn);
}

export function t(key, vars = null) {
  const dict = TRANSLATIONS[currentLang] || TRANSLATIONS.de;
  const parts = key.split('.');
  let val = dict;
  for (const p of parts) {
    val = val?.[p];
  }
  if (typeof val !== 'string') return key;
  if (!vars) return val;
  return val.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
}
