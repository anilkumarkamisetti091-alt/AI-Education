import { useLang, LANGS } from '../context/LanguageContext.jsx';

export default function LanguageToggle() {
  const { lang, setLang, t } = useLang();
  return (
    <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label={t('language')}
      className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-medium">
      {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
    </select>
  );
}
