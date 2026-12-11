# Person 2: Frontend and UI (EduConnect)

React + Tailwind + React Router. Works **alone** from minute one thanks to a built-in fake backend, then switches to the real API with one setting.

Needs **Node 20.19 or newer** (or 22+).

## 1. Run it (3 minutes)
```bash
npm install
copy .env.example .env      # Mac/Linux: cp .env.example .env
npm run dev                 # http://localhost:5173
```
- `VITE_MOCK=1` in `.env` -> fake backend inside the browser, no server needed. Click **Quick demo login** (Student / Professor / Parent).
- `VITE_MOCK=0` -> talks to the real backend. In dev, `/api` is forwarded to `http://localhost:5000` (Person 1's server now, Person 3's later). Restart `npm run dev` after changing `.env`.
- With the real server: start it (`server/`, `npm start`), set `VITE_MOCK=0`, then log in with the form (`student@demo.com` / `demo1234`) or the demo buttons (server needs `ALLOW_DEV_HEADER=1`).
- Tests: `npm test` (translations + whole flow on the mock), `npm run test:render` (every page renders without crashing).

## 2. What you built
| Area | Files |
|---|---|
| Public | `pages/Landing.jsx`, `Login.jsx` (form + demo buttons), `Register.jsx` (role + language choice) |
| Student | `pages/student/Dashboard.jsx` (stats, weak-area bars, alerts, parent report preview), `DoubtSolver.jsx` (text + photo, history), `Quiz.jsx` (generate, take, review), `Planner.jsx` |
| Professor | `pages/professor/DoubtInbox.jsx` (pending/resolved tabs, reply), `CreateQuiz.jsx` |
| Parent | `pages/parent/Dashboard.jsx` (child progress, alerts, weekly report), `LinkChild.jsx` |
| Shared | `components/Layout.jsx` (role-based nav), `DoubtThread.jsx`, `QuizGenerator.jsx`, `NotificationBell.jsx`, `Markdown.jsx` (safe), `ui.jsx`, `imageUtil.js` (shrinks phone photos) |
| Languages | `locales/en.js te.js hi.js ta.js` + `context/LanguageContext.jsx` |
| Auth/session | `context/AuthContext.jsx`, `components/ProtectedRoute.jsx` |
| API | `api/client.js` (the only place that calls the backend), `api/mock.js` (fake backend) |

## 3. How the important things work
- **Language:** the toggle in the top bar changes the whole UI **and** is sent as `language` to the AI, so a Telugu UI gets Telugu answers, quizzes and plans.
- **Doubt flow:** ask (text/photo) -> AI answer -> **Ask Professor** button. If the AI is unsure, the page shows "we sent this to a professor" automatically. While waiting, the page checks for the professor's reply every 5 seconds.
- **Photos:** resized in the browser to max 1600px JPEG before sending (fast, and under the server's 5 MB limit).
- **Roles:** `ProtectedRoute` sends a student who opens `/professor` back to `/student`.
- **Errors:** every call shows a readable message in a red box with a Try again link.
- **Notifications:** the bell polls `/notifications` every 10 seconds (professor gets new-doubt alerts, student gets reply alerts).

## 4. What the frontend expects from the backend
Person 1's AI endpoints and **Person 3's server already provide everything below** (the real server also has demo accounts, password `demo1234`). This table is the contract if anything changes:

| Endpoint | Request | Response |
|---|---|---|
| `POST /auth/register` | `{name, email, password, role, language}` | `{token, user: {id, name, role, language}}` |
| `POST /auth/login` | `{email, password}` | `{token, user}` |
| `GET /parent/children` | | `{children: [{id, name}]}` (approved links only) |
| `GET /parent/children/:id/overview` | | `{child: {id, name}, progress, weak_areas, alerts, report}` |
| `POST /parent/link` | `{identifier}` (student email or code) | `{status: 'pending'}` |
| `GET /auth/me` | | `{user}` (students include `invite_code`) |
| `GET /notifications` | | `{notifications: [{id, message, created_at, read}], unread}` |
| `POST /notifications/read` | | `{ok: true}` (the bell calls it when opened) |
| `GET /links/pending` | (student) | `{requests: [{id, parent_name, created_at}]}` |
| `PUT /links/:id/approve` and `/reject` | (student) | `{status}` |

- The student dashboard shows the student's **invite code** and any **parent requests** (Approve / Reject). A parent sees nothing until the student approves.
- Send the token as `Authorization: Bearer <token>` (the client already does this). Errors must be `{ "error": "message" }`.
- On the real backend, if a call returns 401, the user simply sees the error; log out and in again.

## 5. Deploy
1. Deploy the backend first and copy its URL.
2. In Vercel or Render (static site): build command `npm run build`, output folder `dist`.
3. Set environment variables: `VITE_MOCK=0` and `VITE_API_URL=https://YOUR-BACKEND/api`.
4. **Easiest:** deploy everything as ONE service with Person 3's `render.yaml` (the server serves your build, so no CORS or `VITE_API_URL` is needed).
5. If the frontend is hosted separately: set `VITE_API_URL`, tell Person 3 to set `FRONTEND_URL` on the server, and add a rewrite rule `/*` -> `/index.html` so page refresh works.

## 6. Your checklist by hour
- **0-2:** agree on the API with the team. Run the app in mock mode.
- **2-10:** polish the layout on mobile, test all 4 languages, fix any text that is too long.
- **10-18:** switch to `VITE_MOCK=0` with Person 1's server; test doubt, escalate, reply.
- **18:** Checkpoint 1: login, doubt, escalate, professor reply works end to end.
- **18-26:** connect Person 3's auth and parent endpoints; test the parent screens.
- **26-32:** loading and empty states, mobile check, screenshots for the PPT.
- **32-36:** rehearse; keep a mock-mode copy open as a backup.

## 7. Common problems
| Problem | Fix |
|---|---|
| "Cannot reach the server" | Backend not running, or `.env` still says `VITE_MOCK=0` without a server |
| Blank Telugu/Hindi/Tamil letters | Needs internet once for Google Fonts (set in `index.html`) |
| Photo upload fails | Use jpeg/png; the app already shrinks it. Check the backend accepts JSON up to 8 MB |
| 404 on page refresh after deploy | Add the `/*` -> `/index.html` rewrite |
| Changes in `.env` not applied | Stop and restart `npm run dev` |
