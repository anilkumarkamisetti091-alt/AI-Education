# Person 3: Backend, Automation and Deployment (EduConnect)

One integrated Node server: **real login, a database, the parent portal, the automation, and Person 1's AI code already plugged in.** It also serves Person 2's React app, so the whole project deploys as one service.

## 1. Run it (5 minutes)
```bash
cd server
npm install
copy .env.example .env        # Mac/Linux: cp .env.example .env
npm start                     # http://localhost:5000
npm test                      # 70+ checks on a throw-away database
```
- The SQLite database is created on first start. Automatic fixture seeding is disabled by default; register accounts through the website.
- `npm run seed` is reserved for isolated development/test fixtures. Do not enable it for real users.
- `AI_MOCK=1` in `.env` = fake AI (free). For real AI set `AI_MOCK=0` and `ANTHROPIC_API_KEY`.
- To use the frontend: in `client/.env` set `VITE_MOCK=0`, run `npm run dev` (it forwards `/api` to port 5000).
- Set `ID_DOCUMENT_SECRET` to a private 64-character hexadecimal key before accepting administrator ID images:
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Back up this key securely
  and keep it stable while applications are pending.

## 2. What you built
| File | Job |
|---|---|
| `db.js` | All tables (users, parent_links, classes, enrollments, materials, doubts, replies, quizzes, attempts, study_plans, notifications, reports, outbox, automation_keys) |
| `data/store.js` | **The only file with database queries.** Same function names as Person 1's dev store, so the AI code needed zero changes |
| `middleware/auth.js` | JWT login tokens (7 days), `requireRole`; client-supplied identity headers are disabled |
| `controllers/auth.js` | Register, login, `/auth/me`. Blocks admin self-registration, hides password hash, no "which one was wrong" hints |
| `controllers/classes.js` | Create class (verified professors), join code, enroll, materials (link-based), class analytics (who is struggling) |
| `controllers/parent.js` | Parent link by email or invite code, **student approval**, children list, overview with weekly report |
| `controllers/misc.js` | Mark notifications read, `/students/:id/progress` (only student, approved parent, their professor, admin), profile |
| `controllers/admin.js` | Verify professors, stats, message log, run automation now |
| `services/automation.js` | **The automation**: weekly AI report + daily alerts to parents, no duplicates |
| `services/notify.js` | Email (Nodemailer) and an `outbox` log of every message |
| `services/cron.js` | Schedules: reports Sundays 9:00, alerts daily 18:00 (India time, changeable in `.env`) |
| `app.js` / `server.js` | Security headers, CORS, rate limits (AI and login), serves the React build |
| `seed.js` | Development fixtures for integration tests |

Files from Person 1 (unchanged): `controllers/doubts.js quizzes.js planner.js insights.js notifications.js`, `services/ai.js prompts.js analytics.js report.js routing.js ...`, `routes/ai.routes.js`.

## 3. Endpoints you added (all under `/api`)
| Endpoint | Who | Notes |
|---|---|---|
| `POST /auth/register`, `POST /auth/login`, `GET /auth/me` | public / any | register: student, professor or parent |
| `POST /auth/admin-login` | public | separate sign-in for platform and college administrators |
| `PUT /profile` | any | name, language, professor `subjects` and `languages` (used to route doubts) |
| `POST /classes`, `GET /classes`, `POST /classes/join`, `GET /classes/:id` | professor / student | |
| `POST /classes/:id/materials`, `GET /classes/:id/analytics` | class owner | notifies students; analytics flags struggling students |
| `POST /parent/link`, `GET /parent/children`, `GET /parent/children/:id/overview` | parent | only **approved** children |
| `GET /links/pending`, `PUT /links/:id/approve`, `PUT /links/:id/reject` | student | the student decides who sees their data |
| `POST /notifications/read` | any | |
| `GET /students/:id/progress` | student / approved parent / their professor / admin | |
| `GET /admin/users`, `PUT /admin/users/:id/status`, `DELETE /admin/users/:id` | admin | view, suspend/reactivate, or delete accounts |
| `GET/POST /admin/colleges` | platform owner | configure colleges and official email domains |
| `POST /admin/application`, `GET /admin/application/me` | college member | submit and check a college administrator application |
| `GET /admin/applications`, `GET /admin/applications/:id/images`, `PUT /admin/applications/:id` | platform owner | manually review applicant images; images are deleted after approval/rejection |
| `GET /admin/users`, `PUT /admin/users/:id/status`, `DELETE /admin/users/:id` | admin | college admins see/manage only their college; platform owner can manage all |
| `GET /admin/professors`, `POST /admin/professors/:id/verify` | admin | professor review is limited to the admin's college |
| `GET /admin/stats`, `GET /admin/outbox` | platform owner | platform-wide operational data |
| `POST /admin/run/weekly-reports`, `POST /admin/run/alerts` | admin | body `{ "force": true }` sends again |

Person 2's frontend already calls all of these (login, parent portal, invite code and approval card, notification bell).

## 4. The automation (your demo star)
1. **Weekly report:** for every approved parent-child link, the AI writes a short report **in the parent's language**, it is saved, emailed, and the parent gets a bell notification.
2. **Daily alerts:** falling scores, 3+ days without activity, or a weak topic -> parent is told. Each alert type is sent **once per week** per child (no spam).
3. **Run it live in the demo** instead of waiting for Sunday:
   ```bash
   npm run send-reports -- --force
   npm run send-alerts -- --force
   ```
   Then show: the terminal output, the parent's bell, and `GET /api/admin/outbox` (every message that was sent). Without SMTP settings, emails are **logged and saved in the outbox** (status `logged`), so the demo works without internet.
4. **Real email (Gmail):** turn on 2-step verification, create an *App password*, then set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_USER`, `SMTP_PASS` (the 16-letter app password), `MAIL_FROM`. Messages then show `sent` in the outbox.
5. **Parent access:** parents request a link inside EduConnect. A student must approve it before parent progress access is available. The student manages fee sharing in the Parent access settings page.

## 5. Security, already done
- Passwords hashed (bcrypt), JWT tokens, passwords never returned, same message for wrong email or wrong password.
- Role checks on every route; **a parent can read only a child the student approved**; students cannot open each other's doubts; professors see only their own class students.
- Nobody can register as admin; professor tools require administrator verification. `AUTO_VERIFY_PROFESSORS=1` is honored only outside production.
- All database queries use parameters (no SQL injection); rate limits on login (200 per 15 min per IP) and AI (30 per minute per user); upload size and type checks; only `http(s)` links in materials.
- API key lives only in `.env` or Render settings.

Identity-header authentication is disabled by default. Users register and sign in with their own accounts; parent access requires student approval and new professors require administrator verification.
Only a trusted platform owner is created through the secure setup command. The owner configures
college email domains, then manually verifies applicant identity and authority before approval.
Accounts can register with valid mail-routing domains before a college is configured; they remain
unassigned and cannot access college-specific tools until the owner adds the domain. Adding it
automatically associates existing accounts with that exact domain. Users should sign out and back in
to refresh their college status. Domain checks do not verify
mailbox ownership. Admin ID images are encrypted using `ID_DOCUMENT_SECRET` and removed from the
database after a decision.

## 6. Deploy to Render (free)
1. Put `client/`, `server/` and `render.yaml` in one GitHub repo (`.env` files are ignored by `.gitignore`).
2. Render dashboard -> **New** -> **Blueprint** -> choose the repo. It reads `render.yaml`.
3. When asked, paste `ANTHROPIC_API_KEY` (and SMTP values if you have them).
4. Wait for the build, open the URL, check `/health`, and register an account.
5. **Free-plan warning:** the disk is wiped when the service restarts or redeploys, and the app sleeps after 15 minutes idle (first visit takes ~1 minute). For permanent data you need a paid disk or PostgreSQL (only `db.js` and `data/store.js` change).
6. Open the site once before judging to wake it up.

## 7. Your checklist by hour
- **0-2:** agree on the API with the team; run `npm test`.
- **2-10:** run the server, register accounts for each role, and test role-specific access.
- **10-18:** plug in the real AI key; with Person 1 and Person 2 test doubt -> escalate -> reply. **Checkpoint 1.**
- **18-26:** parent linking flow, automation run, outbox, email settings. **Checkpoint 2.**
- **26-32:** deploy to Render, test on a phone, fix CORS or env problems.
- **32-36:** record the **backup demo video**, prepare the PPT, rehearse.

## 8. Demo script (3 minutes)
1. Student Ravi (Telugu UI) uploads a photo of a maths problem -> Telugu answer.
2. "Still confused" -> **Ask Professor** -> switch to Dr. Lakshmi: the doubt is in her inbox -> reply.
3. Back to Ravi: bell shows the reply. He takes an AI quiz; the weak topic appears.
4. Terminal: `npm run send-reports -- --force`. Show the parent's bell and the outbox: **a Telugu report was written and sent automatically.**
5. Close with privacy: the parent sees only what the student approved.

## 9. Honest limits
- The real Claude API, real SMTP email and the Render deploy could not be tested here (no keys or accounts). Everything else is covered by `npm test`. Test email once yourself before the demo.
- Materials are links (no file upload). There is no assignments feature, so "missed work" alerts are not included.
- Classes and materials have backend endpoints but no screens yet. Add them last if time remains.

## 10. Common problems
| Problem | Fix |
|---|---|
| `better-sqlite3` install fails | Use Node 20 or 22 (LTS). On Windows install the "Desktop development with C++" build tools only if no prebuilt file is found |
| 401 everywhere in the browser | `VITE_MOCK=0` in `client/.env`, restart `npm run dev`, log in again |
| Demo buttons say "Please log in" | `ALLOW_DEV_HEADER=1` is missing on the server |
| New professor gets no doubts | Set their subjects with `PUT /profile`, or leave empty: doubts then go to every professor's inbox |
| Report says `[MOCK ...]` | `AI_MOCK` is still `1` |
| Emails only "logged" | SMTP settings are empty (that is the offline demo mode) |
| 503 "AI service is busy" | Check the key and credits in the server console; set `AI_MOCK=1` as a backup |
