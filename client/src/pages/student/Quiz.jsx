import { useState } from 'react';
import { api } from '../../api/client.js';
import { useLang } from '../../context/LanguageContext.jsx';
import { ErrorBox } from '../../components/ui.jsx';
import QuizGenerator from '../../components/QuizGenerator.jsx';

// 3 stages: generate -> take -> result
export default function Quiz() {
  const { t } = useLang();
  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const start = (q) => { setQuiz(q); setAnswers(Array(q.questions.length).fill(null)); setResult(null); };
  const reset = () => { setQuiz(null); setResult(null); setError(''); };

  const submit = async () => {
    setError(''); setLoading(true);
    try { setResult(await api.quizzes.attempt(quiz.id, answers)); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  if (!quiz) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <h1 className="text-2xl font-bold">📝 {t('quizzes')}</h1>
        <QuizGenerator onCreated={start} />
      </div>
    );
  }

  if (result) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="card text-center">
          <p className="text-slate-500">{t('yourScore')}</p>
          <p className="text-5xl font-extrabold text-indigo-600">{result.score}/{result.total}</p>
          <p className="mt-1 text-slate-500">{result.percent}%</p>
          {result.weak_topics_this_quiz.length > 0 && (
            <p className="mt-3 text-sm text-amber-700">⚠️ {t('weakAreas')}: {result.weak_topics_this_quiz.join(', ')}</p>
          )}
        </div>

        <h2 className="font-bold">{t('review')}</h2>
        {result.review.map((r, i) => (
          <div key={i} className={`card space-y-2 ${r.correct ? 'ring-emerald-300' : 'ring-red-300'}`}>
            <p className="font-semibold">{i + 1}. {r.question} {r.correct ? '✅' : '❌'}</p>
            <ul className="space-y-1 text-sm">
              {r.options.map((o, j) => (
                <li key={j} className={`rounded px-2 py-1 ${j === r.correct_index ? 'bg-emerald-100 font-semibold' : j === r.chosen ? 'bg-red-100' : ''}`}>{o}</li>
              ))}
            </ul>
            {!r.correct && <p className="text-sm text-slate-600">{t('correctAnswer')}: <b>{r.options[r.correct_index]}</b></p>}
            {r.explanation && <p className="text-sm text-slate-500">💡 {r.explanation}</p>}
          </div>
        ))}
        <button className="btn btn-primary" onClick={reset}>{t('newQuiz')}</button>
      </div>
    );
  }

  const answered = answers.filter((a) => a !== null).length;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">{quiz.title}</h1>
        <span className="text-sm text-slate-500">{answered}/{quiz.questions.length}</span>
      </div>
      {quiz.questions.map((q, i) => (
        <div key={i} className="card space-y-3">
          <p className="font-semibold">{i + 1}. {q.question}</p>
          {q.options.map((o, j) => (
            <label key={j} className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm ${answers[i] === j ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'}`}>
              <input type="radio" name={`q${i}`} checked={answers[i] === j} onChange={() => setAnswers(answers.map((a, k) => (k === i ? j : a)))} />
              {o}
            </label>
          ))}
        </div>
      ))}
      <ErrorBox message={error} />
      <div className="flex gap-2">
        <button className="btn btn-primary" onClick={submit} disabled={loading}>{loading ? t('loading') : t('submitQuiz')}</button>
        <button className="btn btn-secondary" onClick={reset}>{t('newQuiz')}</button>
      </div>
    </div>
  );
}
