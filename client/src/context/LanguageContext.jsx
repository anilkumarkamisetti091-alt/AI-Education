import { createContext, useContext, useState, useEffect } from 'react';
import en from '../locales/en.js';
import te from '../locales/te.js';
import hi from '../locales/hi.js';
import ta from '../locales/ta.js';
import kn from '../locales/kn.js';
import ml from '../locales/ml.js';
import bn from '../locales/bn.js';
import mr from '../locales/mr.js';
import gu from '../locales/gu.js';
import pa from '../locales/pa.js';
import or from '../locales/or.js';

export const LANGS = [
  { code: 'en', label: 'English' },
  { code: 'te', label: 'తెలుగు' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'ta', label: 'தமிழ்' },
  { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'ml', label: 'മലയാളം' },
  { code: 'bn', label: 'বাংলা' },
  { code: 'mr', label: 'मराठी' },
  { code: 'gu', label: 'ગુજરાતી' },
  { code: 'pa', label: 'ਪੰਜਾਬੀ' },
  { code: 'or', label: 'ଓଡ଼ିଆ' },
];
const dict = { en, te, hi, ta, kn, ml, bn, mr, gu, pa, or };

const LangCtx = createContext(null);
export const useLang = () => useContext(LangCtx);

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => localStorage.getItem('ec_lang') || 'en');
  const setLang = (l) => { if (dict[l]) { setLangState(l); localStorage.setItem('ec_lang', l); } };
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  // t('key') -> text in the chosen language, falls back to English, then to the key itself
  const t = (key) => dict[lang]?.[key] ?? en[key] ?? key;

  return <LangCtx.Provider value={{ lang, setLang, t }}>{children}</LangCtx.Provider>;
}
