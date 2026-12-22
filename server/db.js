// Database connection + tables (SQLite). One file, no database server to install.
// To move to PostgreSQL later, only db.js and data/store.js need to change.
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'educonnect.db');
if (DB_PATH !== ':memory:') fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS colleges (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  email_domain TEXT NOT NULL UNIQUE COLLATE NOCASE,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student','professor','parent','admin')),
  language TEXT NOT NULL DEFAULT 'en',
  grade TEXT,
  bio TEXT,
  subjects TEXT,            -- JSON array (professor)
  languages TEXT,           -- JSON array (professor)
  verified INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  college_id TEXT REFERENCES colleges(id) ON DELETE SET NULL,
  invite_code TEXT UNIQUE,  -- students: parents can link using this
  email_verified INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_applications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  college_id TEXT REFERENCES colleges(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','approved','rejected')),
  id_image_ciphertext BLOB,
  id_image_iv BLOB,
  id_image_tag BLOB,
  id_image_mime TEXT,
  authority_image_ciphertext BLOB,
  authority_image_iv BLOB,
  authority_image_tag BLOB,
  authority_image_mime TEXT,
  scan_report TEXT,
  review_note TEXT,
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_challenges (
  email TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('register', 'password_reset')),
  code_hash TEXT NOT NULL,
  payload TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (email, purpose)
);

CREATE TABLE IF NOT EXISTS parent_links (
  id TEXT PRIMARY KEY,
  parent_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('pending','approved','rejected')),
  created_at TEXT NOT NULL,
  UNIQUE (parent_id, student_id)
);

CREATE TABLE IF NOT EXISTS classes (
  id TEXT PRIMARY KEY,
  professor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  join_code TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS enrollments (
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TEXT NOT NULL,
  PRIMARY KEY (class_id, student_id)
);
CREATE TABLE IF NOT EXISTS materials (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('note','video','pdf')),
  url TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS class_rules (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rule_acknowledgements (
  rule_id TEXT NOT NULL REFERENCES class_rules(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  acknowledged_at TEXT NOT NULL,
  PRIMARY KEY (rule_id, student_id)
);

CREATE TABLE IF NOT EXISTS assignments (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  instructions TEXT NOT NULL,
  due_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS assignment_submissions (
  assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  response TEXT NOT NULL,
  submitted_at TEXT NOT NULL,
  grade INTEGER,
  feedback TEXT,
  graded_at TEXT,
  PRIMARY KEY (assignment_id, student_id)
);

CREATE TABLE IF NOT EXISTS attendance (
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attendance_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('present','absent','late','excused')),
  recorded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (class_id, student_id, attendance_date)
);

CREATE TABLE IF NOT EXISTS parent_message_preferences (
  parent_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  fees_enabled INTEGER NOT NULL DEFAULT 0,
  fee_portal_access_enabled INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (parent_id, student_id)
);

CREATE TABLE IF NOT EXISTS cohorts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  department TEXT NOT NULL,
  academic_year TEXT NOT NULL,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cohort_students (
  cohort_id TEXT NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  added_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  added_at TEXT NOT NULL,
  PRIMARY KEY (cohort_id, student_id)
);
CREATE TABLE IF NOT EXISTS cohort_announcements (
  id TEXT PRIMARY KEY,
  cohort_id TEXT NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS fee_records (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'due' CHECK (status IN ('due','paid')),
  receipt_number TEXT,
  received_at TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_fee_records_student ON fee_records(student_id,due_date);

CREATE TABLE IF NOT EXISTS safety_reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  class_id TEXT REFERENCES classes(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN ('bullying','harassment','unsafe_behavior','accessibility','other')),
  details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_review','resolved')),
  created_at TEXT NOT NULL,
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_safety_reports_reporter ON safety_reports(reporter_id, created_at);
CREATE INDEX IF NOT EXISTS idx_safety_reports_class ON safety_reports(class_id, created_at);

CREATE TABLE IF NOT EXISTS doubts (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  has_image INTEGER NOT NULL DEFAULT 0,
  language TEXT,
  subject TEXT,
  topic TEXT,
  ai_answer TEXT,
  follow_up_tip TEXT,
  confidence REAL,
  status TEXT NOT NULL DEFAULT 'ai' CHECK (status IN ('ai','escalated','resolved')),
  escalated_reason TEXT,
  professor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_doubts_student ON doubts(student_id);
CREATE INDEX IF NOT EXISTS idx_doubts_status ON doubts(status, professor_id);

CREATE TABLE IF NOT EXISTS doubt_replies (
  id TEXT PRIMARY KEY,
  doubt_id TEXT NOT NULL REFERENCES doubts(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quizzes (
  id TEXT PRIMARY KEY,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  subject TEXT,
  topic TEXT,
  difficulty TEXT,
  language TEXT,
  questions TEXT NOT NULL,   -- JSON
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS quiz_attempts (
  id TEXT PRIMARY KEY,
  quiz_id TEXT NOT NULL,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  score INTEGER NOT NULL,
  total INTEGER NOT NULL,
  percent INTEGER NOT NULL,
  topic_results TEXT NOT NULL, -- JSON
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attempts_student ON quiz_attempts(student_id, created_at);

CREATE TABLE IF NOT EXISTS study_plans (
  student_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  data TEXT NOT NULL,        -- JSON
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS career_roadmaps (
  student_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  data TEXT NOT NULL,        -- JSON
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS placement_records (
  id TEXT PRIMARY KEY,
  college_id TEXT NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
  student_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  student_name TEXT NOT NULL,
  student_email TEXT,
  department TEXT NOT NULL,
  graduation_year TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'not_placed' CHECK (status IN ('placed','interviewing','offer_pending','higher_studies','not_placed')),
  company TEXT,
  role_title TEXT,
  package_lpa REAL,
  placed_date TEXT,
  notes TEXT,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_placement_records_college ON placement_records(college_id, graduation_year, status);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT,
  message TEXT NOT NULL,
  ref_id TEXT,
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at);

-- Automation tables
CREATE TABLE IF NOT EXISTS reports (          -- every weekly report the AI wrote
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  language TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS outbox (           -- every email message the system sent (or logged)
  id TEXT PRIMARY KEY,
  user_id TEXT,
  channel TEXT NOT NULL,
  recipient TEXT,
  subject TEXT,
  body TEXT NOT NULL,
  status TEXT NOT NULL,                        -- sent | logged | failed
  error TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS automation_keys (  -- stops the same alert/report being sent twice
  key TEXT PRIMARY KEY,
  created_at TEXT NOT NULL
);
`);

const nullableUserReferenceMigrations = [
  {
    table: 'attendance',
    column: 'recorded_by',
    create: `CREATE TABLE attendance_account_migration (
      class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      attendance_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('present','absent','late','excused')),
      recorded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (class_id, student_id, attendance_date)
    )`,
    columns: 'class_id,student_id,attendance_date,status,recorded_by,updated_at',
  },
  {
    table: 'cohorts',
    column: 'created_by',
    create: `CREATE TABLE cohorts_account_migration (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      department TEXT NOT NULL,
      academic_year TEXT NOT NULL,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    )`,
    columns: 'id,name,department,academic_year,created_by,created_at',
  },
  {
    table: 'cohort_students',
    column: 'added_by',
    create: `CREATE TABLE cohort_students_account_migration (
      cohort_id TEXT NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      added_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      added_at TEXT NOT NULL,
      PRIMARY KEY (cohort_id, student_id)
    )`,
    columns: 'cohort_id,student_id,added_by,added_at',
  },
  {
    table: 'cohort_announcements',
    column: 'author_id',
    create: `CREATE TABLE cohort_announcements_account_migration (
      id TEXT PRIMARY KEY,
      cohort_id TEXT NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
      author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
    columns: 'id,cohort_id,author_id,title,message,created_at',
  },
  {
    table: 'fee_records',
    column: 'created_by',
    create: `CREATE TABLE fee_records_account_migration (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      description TEXT NOT NULL,
      amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
      currency TEXT NOT NULL DEFAULT 'INR',
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'due' CHECK (status IN ('due','paid')),
      receipt_number TEXT,
      received_at TEXT,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    columns: 'id,student_id,description,amount_paise,currency,due_date,status,receipt_number,received_at,created_by,created_at,updated_at',
  },
];

const tablesNeedingMigration = nullableUserReferenceMigrations.filter(({ table, column }) =>
  db.prepare(`PRAGMA table_info("${table}")`).all().some((info) => info.name === column && info.notnull));
if (tablesNeedingMigration.length) {
  db.pragma('foreign_keys = OFF');
  try {
    db.transaction(() => {
      for (const migration of tablesNeedingMigration) {
        const { table, create, columns } = migration;
        const temporary = `${table}_account_migration`;
        db.exec(create);
        db.exec(`INSERT INTO "${temporary}" (${columns}) SELECT ${columns} FROM "${table}"`);
        db.exec(`DROP TABLE "${table}"`);
        db.exec(`ALTER TABLE "${temporary}" RENAME TO "${table}"`);
      }
    })();
  } finally {
    db.pragma('foreign_keys = ON');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_fee_records_student ON fee_records(student_id,due_date)');
}

const userColumns = new Set(db.prepare('PRAGMA table_info(users)').all().map((column) => column.name));
if (!userColumns.has('email_verified')) {
  db.exec('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 1');
}
if (!userColumns.has('active')) {
  db.exec('ALTER TABLE users ADD COLUMN active INTEGER NOT NULL DEFAULT 1');
}
if (!userColumns.has('college_id')) {
  db.exec('ALTER TABLE users ADD COLUMN college_id TEXT REFERENCES colleges(id) ON DELETE SET NULL');
}
const legacyContactFields = ['phone', 'whatsapp_opt_in', 'whatsapp_opted_in_at'].filter((column) => userColumns.has(column));
if (legacyContactFields.length) {
  const clearLegacyContact = legacyContactFields.map((column) => `${column} = ${column === 'whatsapp_opt_in' ? '0' : 'NULL'}`).join(', ');
  db.exec(`UPDATE users SET ${clearLegacyContact}`);
}
db.prepare("DELETE FROM outbox WHERE channel = 'whatsapp'").run();
db.prepare("DELETE FROM automation_keys WHERE key LIKE '%whatsapp%'").run();

const adminAppColumns = db.prepare('PRAGMA table_info(admin_applications)').all();
const adminAppCollegeCol = adminAppColumns.find((column) => column.name === 'college_id');
if (adminAppCollegeCol?.notnull) {
  const hasScanReport = adminAppColumns.some((column) => column.name === 'scan_report');
  db.pragma('foreign_keys = OFF');
  try {
    db.transaction(() => {
      db.exec(`CREATE TABLE admin_applications_nullable_college_migration (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        college_id TEXT REFERENCES colleges(id) ON DELETE SET NULL,
        status TEXT NOT NULL CHECK (status IN ('pending','approved','rejected')),
        id_image_ciphertext BLOB,
        id_image_iv BLOB,
        id_image_tag BLOB,
        id_image_mime TEXT,
        authority_image_ciphertext BLOB,
        authority_image_iv BLOB,
        authority_image_tag BLOB,
        authority_image_mime TEXT,
        scan_report TEXT,
        review_note TEXT,
        reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
        reviewed_at TEXT,
        created_at TEXT NOT NULL
      )`);
      const copyCols = `id,user_id,college_id,status,id_image_ciphertext,id_image_iv,id_image_tag,id_image_mime,
        authority_image_ciphertext,authority_image_iv,authority_image_tag,authority_image_mime${hasScanReport ? ',scan_report' : ''},
        review_note,reviewed_by,reviewed_at,created_at`;
      db.exec(`INSERT INTO admin_applications_nullable_college_migration (${copyCols}) SELECT ${copyCols} FROM admin_applications`);
      db.exec('DROP TABLE admin_applications');
      db.exec('ALTER TABLE admin_applications_nullable_college_migration RENAME TO admin_applications');
    })();
  } finally {
    db.pragma('foreign_keys = ON');
  }
} else if (!adminAppColumns.some((column) => column.name === 'scan_report')) {
  db.exec('ALTER TABLE admin_applications ADD COLUMN scan_report TEXT');
}

module.exports = db;
