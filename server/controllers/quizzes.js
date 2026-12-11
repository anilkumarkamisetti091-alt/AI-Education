// AI quiz generation + instant grading
const store = require('../data/store');
const { askClaudeJSON } = require('../services/ai');
const { quizSystemPrompt } = require('../services/prompts');
const { httpError, normLang } = require('../services/utils');
const { MAX_NOTES_CHARS, MAX_QUIZ_QUESTIONS } = require('../services/constants');

// Keeps only well-formed questions (4 options, valid correct_index)
function validateQuestions(raw) {
  const list = Array.isArray(raw?.questions) ? raw.questions : [];
  return list
    .filter((q) => q && q.question && Array.isArray(q.options) && q.options.length === 4 &&
      Number.isInteger(q.correct_index) && q.correct_index >= 0 && q.correct_index <= 3)
    .map((q) => ({
      question: String(q.question),
      options: q.options.map(String),
      correct_index: q.correct_index,
      topic: String(q.topic || 'General').trim(),
      explanation: String(q.explanation || ''),
    }));
}

// Students must not receive the answers before they attempt the quiz
const hideAnswers = (quiz) => ({
  ...quiz,
  questions: quiz.questions.map(({ correct_index, explanation, ...rest }) => rest),
});

// POST /quizzes/generate
// body: { topic?, subject?, notes?, numQuestions? (1-100), difficulty? easy|medium|hard, language? }
exports.generateQuiz = async (req, res) => {
  const topic = String(req.body.topic || '').trim().slice(0, 200);
  const notes = String(req.body.notes || '').trim().slice(0, MAX_NOTES_CHARS);
  if (!topic && !notes) throw httpError(400, 'Send a topic or some notes');

  const requestedCount = req.body.numQuestions === undefined ? 5 : Number(req.body.numQuestions);
  if (!Number.isInteger(requestedCount) || requestedCount < 1 || requestedCount > MAX_QUIZ_QUESTIONS) {
    throw httpError(400, `numQuestions must be an integer between 1 and ${MAX_QUIZ_QUESTIONS}`);
  }
  const numQuestions = requestedCount;
  const difficulty = ['easy', 'medium', 'hard'].includes(req.body.difficulty) ? req.body.difficulty : 'medium';
  const language = normLang(req.body.language || req.user.language);

  const raw = await askClaudeJSON({
    kind: 'quiz',
    system: quizSystemPrompt({ numQuestions, difficulty, language, hasNotes: !!notes }),
    userContent: `Subject: ${req.body.subject || 'not specified'}\nTopic: ${topic || 'from notes'}\n` + (notes ? `\nNOTES:\n${notes}` : ''),
    maxTokens: Math.min(32000, 2000 + numQuestions * 300),
    mockData: { numQuestions, topic: topic || 'Quadratic Equations' },
  });

  const questions = validateQuestions(raw);
  if (questions.length !== numQuestions) {
    throw httpError(502, `AI returned ${questions.length} valid questions; ${numQuestions} were requested. Please try again.`);
  }

  const quiz = await store.createQuiz({
    created_by: req.user.id,
    title: String(raw.title || `${topic || 'Notes'} quiz`),
    subject: req.body.subject || null,
    topic: topic || null,
    difficulty,
    language,
    questions,
  });
  res.status(201).json({ quiz: req.user.role === 'student' ? hideAnswers(quiz) : quiz });
};

// GET /quizzes/:id   (answers hidden for students)
exports.getQuiz = async (req, res) => {
  const quiz = await store.getQuiz(req.params.id);
  if (!quiz) throw httpError(404, 'Quiz not found');
  res.json({ quiz: req.user.role === 'student' ? hideAnswers(quiz) : quiz });
};

// POST /quizzes/:id/attempt   body: { answers: [0,2,null,1,...] }  (index per question, null = skipped)
exports.attemptQuiz = async (req, res) => {
  const quiz = await store.getQuiz(req.params.id);
  if (!quiz) throw httpError(404, 'Quiz not found');
  const answers = req.body.answers;
  if (!Array.isArray(answers) || answers.length !== quiz.questions.length) {
    throw httpError(400, `answers must be an array of ${quiz.questions.length} items`);
  }

  let score = 0;
  const topic_results = {};
  const review = quiz.questions.map((q, i) => {
    const chosen = Number.isInteger(answers[i]) ? answers[i] : null;
    const correct = chosen === q.correct_index;
    if (correct) score++;
    const t = (topic_results[q.topic] ||= { correct: 0, total: 0 });
    t.total++;
    if (correct) t.correct++;
    return { question: q.question, options: q.options, chosen, correct_index: q.correct_index, correct, topic: q.topic, explanation: q.explanation };
  });

  const total = quiz.questions.length;
  const percent = Math.round((score / total) * 100);
  const attempt = await store.saveAttempt({ quiz_id: quiz.id, student_id: req.user.id, score, total, percent, topic_results });

  const weak_topics_this_quiz = Object.entries(topic_results)
    .filter(([, r]) => r.correct / r.total < 0.5)
    .map(([topic]) => topic);

  res.status(201).json({ attempt, score, total, percent, weak_topics_this_quiz, review });
};
