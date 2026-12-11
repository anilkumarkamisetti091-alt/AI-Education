# Person 1: AI and Smart Logic (EduConnect)

Everything here is tested. It runs alone, with **no database and no login system**, so you are never blocked by Person 2 or Person 3.

## 1. Run it (5 minutes)
```bash
npm install
copy .env.example .env      # Windows   (Mac/Linux: cp .env.example .env)
npm start                   # server on http://localhost:5000
npm test                    # in a 2nd terminal: runs the whole demo flow
```
- `.env` has `AI_MOCK=1` by default: fake answers, free, no key needed. Use this for development and for Person 2's UI work.
- For real AI: put your key in `ANTHROPIC_API_KEY` and set `AI_MOCK=0`.
- Authentication is provided by the integrated server; do not use client-supplied user IDs.
- Tip: in mock mode, a doubt containing the word "escalate" triggers automatic escalation.

## 2. What you built
| File | Job |
|---|---|
| `services/ai.js` | The only file that calls Claude. Retries bad JSON once. Mock mode. |
| `services/prompts.js` | All prompts. **Tune answers here.** |
| `controllers/doubts.js` | Doubt solver (text and photo), auto-escalation, professor reply |
| `services/routing.js` | Picks the professor: subject match, then language, then least busy |
| `controllers/quizzes.js` | Quiz generation, validation, instant grading, hides answers from students |
| `controllers/planner.js` | 7-day plan from exams, hours and weak topics; never exceeds daily limit |
| `services/analytics.js` | Weak areas, progress, streak, alerts (pure code, no AI cost) |
| `services/report.js` | Weekly parent report text in the parent's language |
| `data/store.js` | **Dev in-memory database** (Person 3 replaces the inside) |
| `middleware/auth.dev.js` | **Dev fake login** (Person 3 replaces with JWT) |

## 3. API (for Person 2)
All under `/api`. Errors always look like `{ "error": "message" }`.

| Endpoint | Who | Body | Returns |
|---|---|---|---|
| `POST /doubts` | student | `{question?, image?: {data: base64, mediaType}, language?}` | `{doubt}` with `ai_answer`, `subject`, `topic`, `confidence`, `status` (`ai` or `escalated`) |
| `POST /doubts/:id/escalate` | student | none | `{doubt}` (status `escalated`, `professor_id`) |
| `GET /doubts/mine` | student | | `{doubts}` |
| `GET /doubts/inbox?status=escalated` | professor | | `{doubts}` |
| `GET /doubts/:id` | student/professor | | `{doubt, replies}` |
| `POST /doubts/:id/reply` | professor | `{message, resolved?}` | `{reply, doubt}` |
| `POST /quizzes/generate` | student/professor | `{topic?, notes?, subject?, numQuestions?, difficulty?, language?}` | `{quiz}` (students get no answers) |
| `POST /quizzes/:id/attempt` | student | `{answers: [0,2,null,1,3]}` | `{score, total, percent, weak_topics_this_quiz, review}` |
| `POST /planner/generate` | student | `{subjects: [{name, examDate}], dailyHours, language?}` | `{plan: {summary, days, milestones, tips}}` |
| `GET /planner/me` | student | | `{plan}` |
| `GET /insights/me` | student | | `{progress, weak_areas, alerts}` |
| `POST /insights/me/report-preview` | student | `{language?}` | `{report}` |

Note for Person 2: `weak_areas[].accuracy` can be `null` (topic seen only in doubts). Show "-" in that case. Image upload: read the file in the browser as base64 (`FileReader.readAsDataURL`) and send the whole data URL as `image.data`.

## 4. Handoff to Person 3
1. **Database:** rewrite each function in `data/store.js` with real queries. Keep the names and return shapes. Nothing else changes.
2. **Auth:** in the main server, mount the routes with the real middleware:
   ```js
   const { requireRole } = require('./middleware/auth');
   app.use('/api', require('./routes/ai.routes')({ requireRole }));
   ```
   Your `requireRole` must set `req.user` (`id`, `name`, `role`, `language`).
3. **Weekly parent report (cron):**
   ```js
   const { generateParentReport } = require('./services/report');
   cron.schedule('0 9 * * 0', async () => {
     for (const link of approvedLinks) {
       const text = await generateParentReport(link.student_id, parent.language);
       await sendEmail(parent, { subject: `Weekly progress report: ${student.name}`, text });
       await store.addNotification({ user_id: parent.id, type: 'weekly_report', message: `Weekly report for ${student.name} is ready`, ref_id: student.id });
     }
   });
   ```
   Only send to parents whose link is **approved** (privacy rule).
4. **Alerts:** `computeInsights(studentId).alerts` gives `falling_scores`, `low_activity`, `weak_topic`. Run it in the cron and notify the parent.
5. **Body size:** keep `express.json({ limit: '8mb' })` so photo doubts work.

## 5. Your checklist by hour
- **0-2:** agree on the API with the team (use section 3).
- **2-10:** `npm start`, run in mock mode, then switch to the real key and test 10 real doubts (English, Telugu, Hindi, Tamil, and a photo).
- **10-18:** test escalation flow with Person 3's real database. Checkpoint 1.
- **18-26:** quiz and planner with real AI; check weak areas on seeded data; connect the parent report to Person 3's cron.
- **26-32:** test bad inputs, tune prompts, check speed.
- **32-36:** rehearse your part of the demo.

## 6. If something goes wrong
| Problem | Fix |
|---|---|
| `ANTHROPIC_API_KEY is missing` | Add the key to `.env`, or set `AI_MOCK=1` |
| `AI service is busy` (503) | Key invalid, no credits, rate limit, or network. See the server console for the real reason. |
| Telugu answer is weak | Edit `doubtSystemPrompt` in `prompts.js` (add "use simple spoken Telugu") |
| Quiz JSON errors | Lower `numQuestions`, or raise `maxTokens` in `quizzes.js` |
| Photo not read | Use jpeg/png, under 5 MB, and send base64 only |
| Demo day internet is bad | Set `AI_MOCK=1` for a backup run, and keep your recorded demo video |
