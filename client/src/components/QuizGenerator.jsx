// Shared by the student quiz page and the professor "Create Quiz" page.
import { useState } from 'react';
import { api } from '../api/client.js';
import { useLang } from '../context/LanguageContext.jsx';
import { ErrorBox } from './ui.jsx';

export default function QuizGenerator({ onCreated }) {
  const { t, lang } = useLang();
  const [form, setForm] = useState({ topic: '', notes: '', numQuestions: 5, difficulty: 'medium' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      const { quiz } = await api.quizzes.generate({ ...form, numQuestions: Number(form.numQuestions), language: lang });
      onCreated(quiz);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <form onSubmit={submit} className="card space-y-4">
      <div>
        <label className="label">{t('topic')}</label>
        <input className="input" value={form.topic} onChange={set('topic')} placeholder={t('topicPlaceholder')} />
      </div>
      <div>
        <label className="label">{t('notes')}</label>
        <textarea className="input" rows={4} value={form.notes} onChange={set('notes')} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">{t('numQuestions')}</label>
          <input type="number" min="1" max="100" step="1" required className="input" value={form.numQuestions} onChange={set('numQuestions')} />
        </div>
        <div>
          <label className="label">{t('difficulty')}</label>
          <select className="input" value={form.difficulty} onChange={set('difficulty')}>
            {['easy', 'medium', 'hard'].map((d) => <option key={d} value={d}>{t(d)}</option>)}
          </select>
        </div>
      </div>
      <ErrorBox message={error} />
      <button className="btn btn-primary" disabled={loading || (!form.topic.trim() && !form.notes.trim())}>
        {loading ? t('loading') : t('generateQuiz')}
      </button>
    </form>
  );
}
