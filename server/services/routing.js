// Decides which professor receives an escalated doubt.
const store = require('../data/store');

// Best match = subject match (required) + same language + least pending doubts.
// Returns null if no professor teaches the subject (doubt then goes to the shared inbox).
async function pickProfessor(subject, language, collegeId) {
  const subj = String(subject || '').toLowerCase();
  if (!subj || subj === 'other' || !collegeId) return null;

  const professors = (await store.listUsersForCollege(collegeId)).filter((p) => p.role === 'professor' && p.verified);
  const candidates = [];
  for (const p of professors) {
    const subjectMatch = (p.subjects || []).some((s) => {
      const x = s.toLowerCase();
      return x === subj || x.includes(subj) || subj.includes(x);
    });
    if (!subjectMatch) continue;
    const languageMatch = (p.languages || []).includes(language);
    const load = await store.countOpenForProfessor(p.id);
    candidates.push({ professor: p, score: (languageMatch ? 20 : 0) - load });
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0].professor;
}

module.exports = { pickProfessor };
