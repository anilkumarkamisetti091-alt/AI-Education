// Career guides catalog + AI-personalized career roadmap (uses EduConnect insights for weak topics)
const store = require('../data/store');
const { CAREER_STREAMS, CAREER_STAGES, filterGuides, getGuideById } = require('../data/careerGuides');
const { askClaudeJSON } = require('../services/ai');
const { careerRoadmapSystemPrompt } = require('../services/prompts');
const { computeInsights } = require('../services/analytics');
const { httpError, normLang } = require('../services/utils');

const ALLOWED_STAGES = new Set(CAREER_STAGES.map((s) => s.id));
const STAGE_LABELS = Object.fromEntries(CAREER_STAGES.map((s) => [s.id, s.label]));

const cleanList = (arr, max = 8) =>
  (Array.isArray(arr) ? arr : []).map((v) => String(v || '').trim()).filter(Boolean).slice(0, max);

function normalizeRoadmap(raw, fallbackCareer) {
  const phases = (Array.isArray(raw?.phases) ? raw.phases : [])
    .filter((p) => p && (p.phase || p.goal))
    .slice(0, 6)
    .map((p) => ({
      phase: String(p.phase || '').trim() || 'Step',
      goal: String(p.goal || '').trim(),
      actions: cleanList(p.actions, 6),
    }));
  if (!phases.length) throw httpError(502, 'AI could not create a valid career roadmap. Please try again.');

  const matches = (Array.isArray(raw?.matches) ? raw.matches : [])
    .filter((m) => m && m.title)
    .slice(0, 4)
    .map((m) => ({
      title: String(m.title).trim(),
      fit_reason: String(m.fit_reason || '').trim(),
      first_step: String(m.first_step || '').trim(),
    }));

  return {
    summary: String(raw?.summary || '').trim(),
    target_career: String(raw?.target_career || fallbackCareer || '').trim(),
    matches,
    phases,
    skills_to_build: cleanList(raw?.skills_to_build, 8),
    exams_and_degrees: cleanList(raw?.exams_and_degrees, 8),
    tips: cleanList(raw?.tips, 6),
  };
}

// GET /careers/guides?stream=&stage=&q=
exports.listGuides = async (req, res) => {
  const guides = filterGuides({
    stream: req.query.stream,
    stage: req.query.stage,
    q: req.query.q,
  });
  res.json({ guides, streams: CAREER_STREAMS, stages: CAREER_STAGES });
};

// GET /careers/guides/:id
exports.getGuide = async (req, res) => {
  const guide = getGuideById(req.params.id);
  if (!guide) throw httpError(404, 'Career guide not found');
  res.json({ guide });
};

// POST /careers/roadmap
// body: { currentStage, stream, interests, strengths?, targetCareer?, language? }
exports.generateRoadmap = async (req, res) => {
  const currentStage = String(req.body?.currentStage || '').trim();
  if (!ALLOWED_STAGES.has(currentStage)) {
    throw httpError(400, 'Choose a valid current stage (after_10, after_12, undergraduate, or postgraduate)');
  }
  const stream = String(req.body?.stream || '').trim().slice(0, 120);
  if (!stream) throw httpError(400, 'Enter your current stream or main subjects');

  const interests = String(req.body?.interests || '').trim().slice(0, 500);
  if (!interests) throw httpError(400, 'Tell us about your interests');

  const strengths = String(req.body?.strengths || '').trim().slice(0, 400);
  const targetCareer = String(req.body?.targetCareer || '').trim().slice(0, 160);
  const language = normLang(req.body?.language || req.user.language);

  const insights = await computeInsights(req.user.id);
  const weakTopics = (insights.weak_areas || [])
    .filter((w) => w.level === 'weak')
    .slice(0, 5)
    .map((w) => w.topic);

  const input = {
    current_stage: STAGE_LABELS[currentStage] || currentStage,
    stream_and_subjects: stream,
    interests,
    strengths: strengths || undefined,
    target_career: targetCareer || undefined,
    recent_average_percent: insights.progress?.quizzes_taken ? insights.progress.average_percent : undefined,
    weak_topics: weakTopics,
  };

  const raw = await askClaudeJSON({
    kind: 'careerRoadmap',
    system: careerRoadmapSystemPrompt(language),
    userContent: JSON.stringify(input, null, 2),
    maxTokens: 2800,
    mockData: {
      currentStage: STAGE_LABELS[currentStage] || currentStage,
      stream,
      interests,
      strengths,
      targetCareer,
      language,
      weakTopics,
    },
  });

  const roadmap = normalizeRoadmap(raw, targetCareer);
  const profile = { currentStage, stream, interests, strengths, targetCareer };
  const saved = await store.saveCareerRoadmap({ student_id: req.user.id, profile, language, roadmap });
  res.status(201).json({
    id: saved.id,
    created_at: saved.created_at,
    profile: saved.profile,
    roadmap: saved.roadmap,
    weak_topics_used: weakTopics,
  });
};

// GET /careers/roadmap/me
exports.myRoadmap = async (req, res) => {
  const saved = await store.getCareerRoadmap(req.user.id);
  if (!saved) throw httpError(404, 'No career roadmap yet');
  res.json({ id: saved.id, created_at: saved.created_at, profile: saved.profile, roadmap: saved.roadmap });
};
