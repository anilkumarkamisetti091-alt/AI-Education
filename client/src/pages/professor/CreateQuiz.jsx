import { useState } from 'react';
import { useLang } from '../../context/LanguageContext.jsx';
import QuizGenerator from '../../components/QuizGenerator.jsx';

// Professors see the correct answers and explanations (students never do before attempting)
export default function CreateQuiz() {
  const { t } = useLang();
  const [quiz, setQuiz] = useState(null);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">📝 {t('createQuiz')}</h1>
      <QuizGenerator onCreated={setQuiz} />
      {quiz && (
        <div className="space-y-3">
          <h2 className="text-lg font-bold">{quiz.title}</h2>
          {quiz.questions.map((q, i) => (
            <div key={i} className="card space-y-2">
              <p className="font-semibold">{i + 1}. {q.question}</p>
              <ul className="space-y-1 text-sm">
                {q.options.map((o, j) => <li key={j} className={`rounded px-2 py-1 ${j === q.correct_index ? 'bg-emerald-100 font-semibold' : ''}`}>{o}</li>)}
              </ul>
              {q.explanation && <p className="text-sm text-slate-500">💡 {q.explanation}</p>}
              <p className="text-xs text-slate-400">{q.topic}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
