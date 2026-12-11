import { useEffect, useState } from 'react';
import { useLang } from '../context/LanguageContext.jsx';

const readSetting = (key) => typeof localStorage !== 'undefined' && localStorage.getItem(key) === 'true';

export default function AccessibilityTools() {
  const { t } = useLang();
  const [largeText, setLargeText] = useState(() => readSetting('ec_large_text'));
  const [highContrast, setHighContrast] = useState(() => readSetting('ec_high_contrast'));
  const [lowData, setLowData] = useState(() => readSetting('ec_low_data'));
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    document.body.classList.toggle('large-text', largeText);
    document.body.classList.toggle('high-contrast', highContrast);
    document.body.classList.toggle('low-data', lowData);
    localStorage.setItem('ec_large_text', String(largeText));
    localStorage.setItem('ec_high_contrast', String(highContrast));
    localStorage.setItem('ec_low_data', String(lowData));
  }, [largeText, highContrast, lowData]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  const speakPage = () => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const text = document.querySelector('main')?.innerText.trim();
    if (!text) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = document.documentElement.lang || 'en';
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <button className="btn btn-secondary" aria-pressed={largeText} onClick={() => setLargeText(!largeText)}>{t('largeText')}</button>
      <button className="btn btn-secondary" aria-pressed={highContrast} onClick={() => setHighContrast(!highContrast)}>{t('highContrast')}</button>
      <button className="btn btn-secondary" aria-pressed={lowData} onClick={() => setLowData(!lowData)}>{t('lowData')}</button>
      {(typeof window !== 'undefined' && 'speechSynthesis' in window) && (speaking
        ? <button className="btn btn-secondary" onClick={() => { window.speechSynthesis.cancel(); setSpeaking(false); }}>{t('stopReading')}</button>
        : <button className="btn btn-secondary" onClick={speakPage}>{t('readAloud')}</button>)}
      <span role="status" className="px-2 text-slate-600">{online ? t('onlineStatus') : t('offlineStatus')}</span>
    </div>
  );
}
