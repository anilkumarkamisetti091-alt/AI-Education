// Fake AI answers used when AI_MOCK=1. Lets Person 2 build the UI and lets you test with no API key.
// Tip: put the word "escalate" in a doubt to test automatic escalation to a professor.
const { addDaysISO } = require('./utils');

module.exports = {
  doubt: ({ question, language }) => ({
    question_text: question || 'Solve 2x + 3 = 11',
    subject: 'Mathematics',
    topic: 'Linear Equations',
    answer:
      `**[MOCK answer in ${language || 'en'}]**\n\n` +
      '**Step 1:** Subtract 3 from both sides: 2x = 8\n\n' +
      '**Step 2:** Divide both sides by 2: x = 4\n\n' +
      '**Check:** 2(4) + 3 = 11 ✔',
    confidence: /escalate/i.test(question || '') ? 0.3 : 0.9,
    needs_professor: false,
    follow_up_tip: 'Try solving 3x - 5 = 10 on your own.',
  }),

  quiz: ({ numQuestions = 5, topic = 'Quadratic Equations' }) => ({
    title: `[MOCK] ${topic} quiz`,
    questions: Array.from({ length: numQuestions }, (_, i) => ({
      question: `Sample question ${i + 1} about ${topic}?`,
      options: ['Option A', 'Option B', 'Option C', 'Option D'],
      correct_index: i % 4,
      topic: i % 2 === 0 ? topic : 'Factorisation',
      explanation: 'Because option ' + 'ABCD'[i % 4] + ' is correct (mock).',
    })),
  }),

  plan: ({ today, dailyHours = 2, subjects = [{ name: 'Mathematics', examDate: today }] }) => {
    const limit = Math.round(dailyHours * 60);
    const round5 = (n) => Math.max(10, Math.round(n / 5) * 5);
    return {
      summary: '[MOCK] Focus on the subject with the nearest exam first, and revise weak topics every day.',
      days: Array.from({ length: 7 }, (_, i) => {
        const subject = subjects[i % subjects.length].name;
        return {
          date: addDaysISO(today, i),
          sessions: [
            { subject, topic: 'Core concepts', minutes: round5(limit * 0.6), type: 'learn' },
            { subject, topic: 'Practice problems', minutes: round5(limit * 0.4), type: 'practice' },
          ],
        };
      }),
      milestones: subjects.map((s) => ({ subject: s.name, by_date: s.examDate, goal: 'Finish syllabus + 2 mock tests' })),
      tips: ['Sleep 7-8 hours', 'Revise before sleeping'],
    };
  },

  report: ({ studentName = 'your child', language = 'en' }) =>
    `[MOCK report in ${language}] ${studentName} studied well this week. Strong in Trigonometry; needs more practice in Quadratic Equations. Please encourage 20 minutes of daily practice.`,
};
