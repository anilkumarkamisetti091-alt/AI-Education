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

  careerRoadmap: ({ currentStage = 'after_12', stream = 'Science', interests = 'problem solving', targetCareer, language = 'en', weakTopics = [] }) => {
    const primary = targetCareer || 'Software & AI Engineering';
    const weakNote = weakTopics.length
      ? `Strengthen ${weakTopics.slice(0, 2).join(' and ')} using EduConnect quizzes.`
      : 'Use weekly EduConnect quizzes to check your core concepts.';
    return {
      summary: `[MOCK roadmap in ${language}] Based on your stage (${currentStage}), stream (${stream}), and interest in ${interests}, ${primary} is a strong direction to explore. Focus on steady fundamentals and one small hands-on project.`,
      target_career: primary,
      matches: [
        {
          title: primary,
          fit_reason: `Aligns well with your ${stream} background and interest in ${interests}.`,
          first_step: 'Explore the curated guide and list two core skills to start this week.',
        },
        {
          title: 'Data Science & Analytics',
          fit_reason: 'Combines structured thinking with real-world problem solving across industries.',
          first_step: 'Try analyzing a simple spreadsheet dataset and write 3 observations.',
        },
      ],
      phases: [
        { phase: 'Next 30 Days', goal: 'Build clarity and fundamentals', actions: [weakNote, 'Read the full career guide and bookmark key entrance exams.'] },
        { phase: 'Months 2–6', goal: 'Develop core skills', actions: ['Complete one beginner course or textbook module.', 'Practice weekly timed quizzes in your strongest and weakest subjects.'] },
        { phase: 'Months 6–12', goal: 'Hands-on proof of work', actions: ['Build one small portfolio project or research brief.', 'Speak with a mentor, professor, or senior in this field.'] },
        { phase: 'Next Academic Milestone', goal: 'Exams, applications, or internships', actions: ['Shortlist colleges, certifications, or internships matching your stream.', 'Follow a balanced 7-day study plan ahead of deadlines.'] },
      ],
      skills_to_build: ['Analytical problem solving', 'Clear written & spoken communication', 'Foundational subject mastery', 'Self-directed project execution'],
      exams_and_degrees: ['Relevant national/state entrance exams (JEE / NEET / CUET / CLAT / CAT / GATE as applicable)', 'Accredited undergraduate degree or diploma matching your stream'],
      tips: ['Focus on steady daily progress instead of cramming.', 'Keep one backup option in a related field.', 'Review weak topics before moving to advanced material.'],
    };
  },
};
