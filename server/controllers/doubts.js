// AI doubt solver + escalation to professor + professor replies
const store = require('../data/store');
const { askClaudeJSON } = require('../services/ai');
const { doubtSystemPrompt } = require('../services/prompts');
const { pickProfessor } = require('../services/routing');
const { httpError, normLang, clamp } = require('../services/utils');
const { DOUBT_CONFIDENCE_THRESHOLD, ALLOWED_IMAGE_TYPES, MAX_IMAGE_BASE64_CHARS } = require('../services/constants');

function cleanImage(image) {
  if (!image) return null;
  let { data, mediaType } = image;
  if (typeof data !== 'string') throw httpError(400, 'image.data must be base64 text');
  const m = data.match(/^data:(.+?);base64,(.*)$/s); // accept "data:image/png;base64,...." too
  if (m) { mediaType = mediaType || m[1]; data = m[2]; }
  if (!ALLOWED_IMAGE_TYPES.includes(mediaType)) throw httpError(400, 'Image must be jpeg, png, gif or webp');
  if (data.length > MAX_IMAGE_BASE64_CHARS) throw httpError(400, 'Image is too large (max about 5 MB)');
  return { data, mediaType };
}

function buildUserContent(question, image) {
  const content = [];
  if (image) content.push({ type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.data } });
  content.push({ type: 'text', text: question ? `Student's question:\n${question}` : 'Solve the question shown in the image.' });
  return content;
}

// Sends a doubt to a professor and notifies them
async function escalate(doubt, reason) {
  const student = await store.getUser(doubt.student_id);
  const professor = await pickProfessor(doubt.subject, doubt.language, student?.college_id);
  const updated = await store.updateDoubt(doubt.id, {
    status: 'escalated',
    escalated_reason: reason,
    professor_id: professor ? professor.id : null,
  });
  if (professor) {
    await store.addNotification({
      user_id: professor.id,
      type: 'new_doubt',
      message: `New ${doubt.subject} doubt: ${String(doubt.question).slice(0, 80)}`,
      ref_id: doubt.id,
    });
  }
  return updated;
}

// POST /doubts   body: { question?, image?: { data, mediaType }, language? }
exports.createDoubt = async (req, res) => {
  const question = String(req.body.question || '').trim().slice(0, 2000);
  const image = cleanImage(req.body.image);
  if (!question && !image) throw httpError(400, 'Send a question or a photo');
  const language = normLang(req.body.language || req.user.language);

  const ai = await askClaudeJSON({
    kind: 'doubt',
    system: doubtSystemPrompt(language),
    userContent: buildUserContent(question, image),
    maxTokens: 1500,
    mockData: { question, language },
  });

  const confidence = clamp(Number(ai.confidence) || 0, 0, 1);
  let doubt = await store.createDoubt({
    student_id: req.user.id,
    question: ai.question_text || question,
    has_image: !!image,
    language,
    subject: ai.subject || 'Other',
    topic: ai.topic || 'General',
    ai_answer: ai.answer || '',
    follow_up_tip: ai.follow_up_tip || '',
    confidence,
    status: 'ai', // ai -> escalated -> resolved
    professor_id: null,
  });

  // Auto-escalation: the AI is unsure or says a professor is needed
  if (confidence < DOUBT_CONFIDENCE_THRESHOLD || ai.needs_professor === true) {
    doubt = await escalate(doubt, confidence < DOUBT_CONFIDENCE_THRESHOLD ? 'low_confidence' : 'ai_flagged');
  }
  res.status(201).json({ doubt });
};

// POST /doubts/:id/escalate   (student clicked "Ask Professor")
exports.escalateDoubt = async (req, res) => {
  const doubt = await store.getDoubt(req.params.id);
  if (!doubt || doubt.student_id !== req.user.id) throw httpError(404, 'Doubt not found');
  if (doubt.status !== 'ai') throw httpError(400, `This doubt is already ${doubt.status}`);
  res.json({ doubt: await escalate(doubt, 'student_request') });
};

// GET /doubts/mine   (student history)
exports.myDoubts = async (req, res) => {
  res.json({ doubts: (await store.listDoubtsByStudent(req.user.id)).reverse() });
};

// GET /doubts/inbox?status=escalated|resolved   (professor)
exports.inbox = async (req, res) => {
  const status = req.query.status === 'resolved' ? 'resolved' : 'escalated';
  res.json({ doubts: await store.listDoubtInbox(req.user.id, status) });
};

// GET /doubts/:id   (the student who asked, or a professor) -> doubt + replies
exports.getDoubt = async (req, res) => {
  const doubt = await store.getDoubt(req.params.id);
  if (!doubt) throw httpError(404, 'Doubt not found');
  const isOwner = req.user.role === 'student' && doubt.student_id === req.user.id;
  const student = req.user.role === 'professor' ? await store.getUser(doubt.student_id) : null;
  const isProfessor = req.user.role === 'professor' && !!req.user.college_id &&
    student?.college_id === req.user.college_id &&
    (!doubt.professor_id || doubt.professor_id === req.user.id);
  if (!isOwner && !isProfessor) throw httpError(403, 'Not allowed');
  res.json({ doubt, replies: await store.listReplies(doubt.id) });
};

// POST /doubts/:id/reply   body: { message, resolved? }   (professor)
exports.replyDoubt = async (req, res) => {
  const message = String(req.body.message || '').trim().slice(0, 4000);
  if (!message) throw httpError(400, 'Reply message is required');
  const doubt = await store.getDoubt(req.params.id);
  if (!doubt) throw httpError(404, 'Doubt not found');
  const student = await store.getUser(doubt.student_id);
  if (!student || !req.user.college_id || student.college_id !== req.user.college_id) throw httpError(404, 'Doubt not found');
  if (doubt.status === 'ai') throw httpError(400, 'Student has not asked a professor for this doubt');
  if (doubt.professor_id && doubt.professor_id !== req.user.id) throw httpError(403, 'This doubt is assigned to another professor');

  const reply = await store.addReply({ doubt_id: doubt.id, sender_id: req.user.id, message });
  const updated = await store.updateDoubt(doubt.id, {
    professor_id: req.user.id, // claims it if it was unassigned
    status: req.body.resolved === false ? 'escalated' : 'resolved',
  });
  await store.addNotification({
    user_id: doubt.student_id,
    type: 'doubt_reply',
    message: `${req.user.name} replied to your doubt`,
    ref_id: doubt.id,
  });
  res.status(201).json({ reply, doubt: updated });
};
