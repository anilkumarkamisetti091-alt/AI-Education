# EduConnect

EduConnect is connected as three folders:

- `person1-ai/` - standalone AI, doubt, quiz, planner, analytics, and report module
- `client/` - React frontend
- `server/` - integrated Node backend, database, authentication, automation, and Person 1 AI integration

The website includes student AI tutoring, study planning and quizzes; professor doubt support,
shared classes, learning resources and student-progress analytics; and parent access only after
the student approves a link request. Public demo logins are not provided. New professor accounts
must be verified by an administrator before accessing professor tools; pending professors can manage
or delete their account. Administrators cannot self-register. Each college has isolated member and
professor administration. A separate platform owner creates colleges, sets their official email
domains, and reviews administrator applicants; only that owner can access platform-wide data. Admin
applicants submit a college ID image and may include authority proof. The owner reviews these manually;
images are encrypted at rest and deleted after approval or rejection. The last active platform owner
cannot be suspended or deleted. Registration creates accounts immediately, rejects malformed addresses,
and checks that the email domain has mail-routing DNS records. A valid domain need not already be
configured: the user can sign in and use personal learning features while unassigned, but college-specific
features remain unavailable. When the platform owner adds the domain under **Colleges**, existing
unassigned accounts using that exact domain are associated automatically; users should sign out and
back in to refresh the college status. DNS checks do not confirm
that a specific inbox is active; confirming that would require a signup code, which is not required.
Password recovery uses a one-time email code.
Quiz generation accepts a requested count from 1 to 100 and returns an error if the AI cannot meet it.
The interface and AI language selection support English, Telugu, Hindi, Tamil, Kannada, Malayalam,
Bengali, Marathi, Gujarati, Punjabi, and Odia.

## Classroom, accessibility, and safety tools

Verified professors can set class rules, post assignments, review submissions, and manually record
attendance. Students can acknowledge rules, submit work, and view only their own attendance and
grades. Parent accounts do not gain access to classroom records through student-link approval.

The header includes larger text, high contrast, read-aloud, and low-data controls. The app shell and
same-origin static assets are cached for offline loading; account data and server actions still need
an internet connection. Low-data mode also avoids remote font downloads and reduces motion.

Students can submit a safety report from **Safety reports**. Reports for a selected class are visible
to that class's professor and administrators; professors do not receive the reporter's account name
or email, while administrators can see the reporter for follow-up. Reports without a class go to
administrators only. This is not an emergency service: immediate danger should be reported directly
to campus staff or local emergency services. Review status does not trigger automatic discipline.
New classroom/accessibility/safety labels use the built-in English fallback in the other language
menus until those terms are translated.

## Cohorts, fees, parent access, and professor analytics

Login identifies the account role from the email and password, so users do not need to choose a role.
Admins can create college cohorts, assign student accounts, and post announcements at `/admin/cohorts`.
Announcements and fee reminders appear inside EduConnect for the relevant students and authorized
parents. No WhatsApp messages or other WhatsApp connections are used.

Administrators manually manage student fee records and receipts at `/admin/fees`. Amounts are
stored in paise and shown in INR. Students can see their own records; an approved parent can see
them only when the student separately enables fee sharing and parent portal access. Students manage
these permissions under **Parent access**. Parents request a link inside EduConnect, and students
must approve it before parent access is granted. Professor
activity is available to administrators at `/admin/professor-analytics`; it displays operational
class, progress, attendance, grading, doubt-response, and resource metrics, not an automatic
professor rating.

The application no longer sends WhatsApp messages. Old saved phone/WhatsApp consent data and
WhatsApp outbox entries are cleared when the server starts after this update. Remove any Twilio
credentials previously configured in your hosting dashboard; they are no longer used by the app.

## Setup

```powershell
cd "D:\AI Education\EduConnect"
npm run install:all
copy server\.env.example server\.env
copy client\.env.example client\.env
```

Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `MAIL_FROM` in `server/.env`
to enable password recovery emails. Registration does not require email verification. Password
reset codes are never written to logs or the outbox.
Also set `ID_DOCUMENT_SECRET` to a private 64-character hexadecimal key (generate one with
`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`). Keep it unchanged and
back it up securely: pending application images cannot be decrypted without the same key. Never
commit it or send it to applicants.

## Approve a professor account

An unverified professor can sign in only to manage or delete their account; an administrator must
approve them before professor tools are available.
To create the first trusted platform owner securely, open PowerShell in the project folder and run:

```powershell
$env:ADMIN_NAME = Read-Host "Administrator name"
$env:ADMIN_EMAIL = Read-Host "Administrator email"
$secure = Read-Host "Choose a unique password (12+ characters)" -AsSecureString
$env:ADMIN_PASSWORD = (New-Object System.Net.NetworkCredential("", $secure)).Password
npm --prefix server run create-admin
Remove-Item Env:ADMIN_NAME, Env:ADMIN_EMAIL, Env:ADMIN_PASSWORD
```

Sign in at `http://localhost:5173/admin/login`. Add each college and its official email domain in
**Colleges**. Review administrator applications in **Applications**: compare the ID card to the
college and verify administrative authority before approving. After approval, the college admin
signs in at the same separate admin login and can manage only their college. Never share the owner
password or commit it to GitHub.

Admin registration is intentionally not public. For a live deployment, set `INITIAL_ADMIN_NAME`,
`INITIAL_ADMIN_EMAIL`, and a unique `INITIAL_ADMIN_PASSWORD` (at least 12 characters) as private
hosting environment variables. The server creates the first platform owner only if none exists.
Do not put these values in source control. Admins can review professor registrations at `/admin`.
On Render's
free tier, keep these private bootstrap values configured so an ephemeral SQLite reset can recreate
the initial admin. With persistent storage, remove them after first setup.

## Go live on Render

The repository URL provided for deployment is currently empty. Put this project in that GitHub
repository first, then in Render choose **New → Blueprint**, connect the repository, and apply
`render.yaml`. Set the prompted `ANTHROPIC_API_KEY` and initial-admin environment variables in
Render's private settings (never in GitHub). The blueprint starts in mock-AI demo mode; set
`AI_MOCK=0` and add a valid Anthropic key in Render to enable live AI answers. The free tier is
suitable for a public demo, not reliable user data storage: SQLite data can be lost when the
service restarts or redeploys.

For a full integrated run, start the backend, then start the frontend:

```powershell
npm run dev:server
npm run dev:client
```

Open `http://localhost:5173`. The Vite app forwards `/api` requests to the backend at `http://localhost:5000`.

## Production-style run

```powershell
npm run build
npm start
```

Open `http://localhost:5000`. The server serves `client/dist` automatically.
