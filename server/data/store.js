// The ONLY file that runs database queries. It keeps the same function names and return shapes as
// Person 1's dev store, so the AI code works unchanged. Everything is async so a later move to
// PostgreSQL needs no changes elsewhere.
const crypto = require('crypto');
const db = require('../db');

const now = () => new Date().toISOString();
const nid = (prefix) => prefix + crypto.randomBytes(5).toString('hex');
const parse = (s, fallback) => { if (s == null) return fallback; try { return JSON.parse(s); } catch { return fallback; } };

// ---------- row -> object helpers ----------
const userOut = (r, withHash = false) => {
  if (!r) return null;
  const u = {
    id: r.id, name: r.name, email: r.email, role: r.role, language: r.language, grade: r.grade, bio: r.bio,
    subjects: parse(r.subjects, []), languages: parse(r.languages, []), verified: !!r.verified, invite_code: r.invite_code,
    email_verified: !!r.email_verified, active: !!r.active, college_id: r.college_id || null, created_at: r.created_at,
  };
  if (withHash) u.password_hash = r.password_hash;
  return u;
};
const doubtOut = (r) => (r ? { ...r, has_image: !!r.has_image } : null);
const quizOut = (r) => (r ? { ...r, questions: parse(r.questions, []) } : null);
const attemptOut = (r) => (r ? { ...r, topic_results: parse(r.topic_results, {}) } : null);
const noteOut = (r) => (r ? { ...r, read: !!r.read } : null);

const INVITE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I confusion
function makeCode(len = 6) {
  let s = '';
  for (let i = 0; i < len; i++) s += INVITE_CHARS[crypto.randomInt(INVITE_CHARS.length)];
  return s;
}
function uniqueCode(table, column) {
  for (let i = 0; i < 20; i++) {
    const c = makeCode();
    if (!db.prepare(`SELECT 1 FROM ${table} WHERE ${column} = ?`).get(c)) return c;
  }
  throw new Error('Could not create a unique code');
}

// Builds "UPDATE table SET a=@a, b=@b WHERE id=@id" from a patch, only for allowed columns
function patchRow(table, id, patch, allowed, idCol = 'id') {
  const keys = Object.keys(patch).filter((k) => allowed.includes(k));
  if (!keys.length) return;
  const set = keys.map((k) => `${k} = @${k}`).join(', ');
  const params = { id };
  for (const k of keys) params[k] = typeof patch[k] === 'boolean' ? Number(patch[k]) : patch[k];
  db.prepare(`UPDATE ${table} SET ${set} WHERE ${idCol} = @id`).run(params);
}

function insertUser(u) {
  const id = u.id || nid('u');
  const invite = u.role === 'student' ? uniqueCode('users', 'invite_code') : null;
  db.prepare(`INSERT INTO users (id,name,email,password_hash,role,language,grade,bio,subjects,languages,verified,active,college_id,invite_code,email_verified,created_at)
    VALUES (@id,@name,@email,@password_hash,@role,@language,@grade,@bio,@subjects,@languages,@verified,@active,@college_id,@invite_code,@email_verified,@created_at)`).run({
    id, name: u.name, email: u.email.toLowerCase(), password_hash: u.password_hash, role: u.role, language: u.language || 'en',
    grade: u.grade || null, bio: u.bio || null,
    subjects: JSON.stringify(u.subjects || []), languages: JSON.stringify(u.languages || []),
    verified: u.verified ? 1 : 0, active: u.active === false ? 0 : 1, college_id: u.college_id || null,
    invite_code: invite, email_verified: u.email_verified === false ? 0 : 1, created_at: now(),
  });
  return userOut(db.prepare('SELECT * FROM users WHERE id = ?').get(id));
}

module.exports = {
  // =============== users ===============
  async createCollege({ name, email_domain }) {
    const row = { id: nid('c'), name, email_domain: email_domain.toLowerCase(), created_at: now() };
    return db.transaction(() => {
      db.prepare('INSERT INTO colleges (id,name,email_domain,created_at) VALUES (@id,@name,@email_domain,@created_at)').run(row);
      db.prepare(`UPDATE users SET college_id = @id WHERE college_id IS NULL AND role != 'admin'
        AND lower(substr(email,instr(email,'@')+1)) = lower(@email_domain)`).run({
        id: row.id, email_domain: row.email_domain,
      });
      return db.prepare('SELECT * FROM colleges WHERE id = ?').get(row.id);
    })();
  },
  async listColleges() { return db.prepare('SELECT * FROM colleges ORDER BY name').all(); },
  async getCollege(id) { return db.prepare('SELECT * FROM colleges WHERE id = ?').get(id) || null; },
  async getCollegeByEmailDomain(emailDomain) {
    return db.prepare('SELECT * FROM colleges WHERE email_domain = ? COLLATE NOCASE AND active = 1').get(emailDomain.toLowerCase()) || null;
  },
  async createUser(u) { return insertUser(u); },
  async getUser(id) { return userOut(db.prepare('SELECT * FROM users WHERE id = ?').get(id)); },
  async getUserByEmail(email) { return userOut(db.prepare('SELECT * FROM users WHERE email = ?').get(String(email).toLowerCase()), true); },
  async getUserByInvite(code) { return userOut(db.prepare('SELECT * FROM users WHERE invite_code = ?').get(code)); },
  async listProfessors() { return db.prepare("SELECT * FROM users WHERE role = 'professor'").all().map((r) => userOut(r)); },
  async listAllUsers() { return db.prepare('SELECT * FROM users ORDER BY created_at DESC').all().map((r) => userOut(r)); },
  async listPlatformAdmins() { return db.prepare("SELECT * FROM users WHERE role = 'admin' AND college_id IS NULL ORDER BY created_at DESC").all().map((r) => userOut(r)); },
  async listUsersForCollege(collegeId) {
    return db.prepare('SELECT * FROM users WHERE college_id = ? ORDER BY created_at DESC').all(collegeId).map((r) => userOut(r));
  },
  async assignUserToCollege(id, collegeId) {
    return db.transaction(() => {
      const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
      if (!row) return null;
      if (row.role === 'admin' || (row.college_id && row.college_id !== collegeId)) return false;
      if (!db.prepare('SELECT 1 FROM colleges WHERE id = ? AND active = 1').get(collegeId)) return false;
      db.prepare('UPDATE users SET college_id = ? WHERE id = ?').run(collegeId, id);
      return userOut(db.prepare('SELECT * FROM users WHERE id = ?').get(id));
    })();
  },
  async listUsersByRole(role) { return db.prepare('SELECT * FROM users WHERE role = ? ORDER BY created_at DESC').all(role).map((r) => userOut(r)); },
  async updateUser(id, patch) {
    const p = { ...patch };
    for (const k of ['subjects', 'languages']) if (Array.isArray(p[k])) p[k] = JSON.stringify(p[k]);
    patchRow('users', id, p, ['name', 'language', 'bio', 'grade', 'subjects', 'languages', 'verified']);
    return this.getUser(id);
  },
  async countUsers() {
    return Object.fromEntries(db.prepare('SELECT role, COUNT(*) AS n FROM users GROUP BY role').all().map((r) => [r.role, r.n]));
  },
  async setUserActive(id, active) {
    return db.transaction(() => {
      const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
      if (!row) return null;
      if (!active && row.active && row.role === 'admin' &&
          db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1 AND college_id IS ?").get(row.college_id).n <= 1) return false;
      db.prepare('UPDATE users SET active = ? WHERE id = ?').run(active ? 1 : 0, id);
      return userOut(db.prepare('SELECT * FROM users WHERE id = ?').get(id));
    })();
  },
  async getAdminApplicationByUser(userId) {
    const row = db.prepare(`SELECT id,user_id,college_id,status,scan_report,review_note,reviewed_at,created_at
      FROM admin_applications WHERE user_id = ?`).get(userId);
    return row ? { ...row, scan_report: row.scan_report ? JSON.parse(row.scan_report) : null } : null;
  },
  async listPendingAdminApplications() {
    return db.prepare(`SELECT a.id,a.user_id,a.college_id,a.status,a.scan_report,a.created_at,u.name,u.email,c.name AS college_name
      FROM admin_applications a JOIN users u ON u.id = a.user_id LEFT JOIN colleges c ON c.id = a.college_id
      WHERE a.status = 'pending' ORDER BY a.created_at`).all().map((row) => ({
      ...row,
      college_name: row.college_name || null,
      scan_report: row.scan_report ? JSON.parse(row.scan_report) : null,
    }));
  },
  async getAdminApplication(id) {
    return db.prepare('SELECT * FROM admin_applications WHERE id = ?').get(id) || null;
  },
  async saveAdminApplication(application) {
    const row = {
      id: nid('aa'), user_id: application.user_id, college_id: application.college_id || null,
      id_image_ciphertext: application.id_image.ciphertext, id_image_iv: application.id_image.iv,
      id_image_tag: application.id_image.tag, id_image_mime: application.id_image.mime,
      authority_image_ciphertext: application.authority_image?.ciphertext || null,
      authority_image_iv: application.authority_image?.iv || null,
      authority_image_tag: application.authority_image?.tag || null,
      authority_image_mime: application.authority_image?.mime || null,
      scan_report: application.scan_report ? JSON.stringify(application.scan_report) : null,
      created_at: now(),
    };
    db.prepare(`INSERT INTO admin_applications
      (id,user_id,college_id,status,id_image_ciphertext,id_image_iv,id_image_tag,id_image_mime,
       authority_image_ciphertext,authority_image_iv,authority_image_tag,authority_image_mime,scan_report,created_at)
      VALUES (@id,@user_id,@college_id,'pending',@id_image_ciphertext,@id_image_iv,@id_image_tag,@id_image_mime,
       @authority_image_ciphertext,@authority_image_iv,@authority_image_tag,@authority_image_mime,@scan_report,@created_at)
      ON CONFLICT(user_id) DO UPDATE SET college_id=excluded.college_id,status='pending',
       id_image_ciphertext=excluded.id_image_ciphertext,id_image_iv=excluded.id_image_iv,
       id_image_tag=excluded.id_image_tag,id_image_mime=excluded.id_image_mime,
       authority_image_ciphertext=excluded.authority_image_ciphertext,authority_image_iv=excluded.authority_image_iv,
       authority_image_tag=excluded.authority_image_tag,authority_image_mime=excluded.authority_image_mime,
       scan_report=excluded.scan_report,
       review_note=NULL,reviewed_by=NULL,reviewed_at=NULL,created_at=excluded.created_at`).run(row);
    return this.getAdminApplicationByUser(application.user_id);
  },
  async decideAdminApplication(id, { approved, reviewed_by, review_note = null, assign_college_id = null }) {
    return db.transaction(() => {
      const application = db.prepare('SELECT * FROM admin_applications WHERE id = ?').get(id);
      if (!application || application.status !== 'pending') return null;
      const user = db.prepare('SELECT id,role,active,college_id FROM users WHERE id = ?').get(application.user_id);
      if (!user || !user.active) return null;
      let targetCollegeId = application.college_id || null;
      if (approved) {
        if (application.college_id && user.college_id !== application.college_id) return null;
        if (!targetCollegeId) targetCollegeId = assign_college_id || user.college_id || null;
        if (!targetCollegeId) return 'COLLEGE_REQUIRED';
        const college = db.prepare('SELECT id FROM colleges WHERE id = ? AND active = 1').get(targetCollegeId);
        if (!college) return 'COLLEGE_NOT_FOUND';
        db.prepare("UPDATE users SET role = 'admin', college_id = ? WHERE id = ?").run(targetCollegeId, user.id);
      }
      db.prepare(`UPDATE admin_applications SET status=?,college_id=?,id_image_ciphertext=NULL,id_image_iv=NULL,id_image_tag=NULL,id_image_mime=NULL,
        authority_image_ciphertext=NULL,authority_image_iv=NULL,authority_image_tag=NULL,authority_image_mime=NULL,
        review_note=?,reviewed_by=?,reviewed_at=? WHERE id=?`).run(
        approved ? 'approved' : 'rejected', targetCollegeId, review_note, reviewed_by, now(), id);
      return { id, user_id: user.id, college_id: targetCollegeId, status: approved ? 'approved' : 'rejected' };
    })();
  },
  async saveAuthChallenge(challenge) {
    db.prepare(`DELETE FROM auth_challenges WHERE expires_at <= ?`).run(now());
    db.prepare(`INSERT INTO auth_challenges (email,purpose,code_hash,payload,created_at,expires_at,attempts)
      VALUES (@email,@purpose,@code_hash,@payload,@created_at,@expires_at,0)
      ON CONFLICT(email,purpose) DO UPDATE SET code_hash=excluded.code_hash,payload=excluded.payload,
      created_at=excluded.created_at,expires_at=excluded.expires_at,attempts=0`).run(challenge);
  },
  async getAuthChallenge(email, purpose) {
    return db.prepare('SELECT * FROM auth_challenges WHERE email = ? AND purpose = ?').get(email, purpose) || null;
  },
  async incrementAuthChallengeAttempts(email, purpose) {
    return db.prepare('UPDATE auth_challenges SET attempts = attempts + 1 WHERE email = ? AND purpose = ?').run(email, purpose).changes;
  },
  async deleteAuthChallenge(email, purpose) {
    return db.prepare('DELETE FROM auth_challenges WHERE email = ? AND purpose = ?').run(email, purpose).changes > 0;
  },
  async consumeAuthChallenge(email, purpose, codeHash) {
    return db.prepare('DELETE FROM auth_challenges WHERE email = ? AND purpose = ? AND code_hash = ?').run(email, purpose, codeHash).changes === 1;
  },
  async updatePassword(email, passwordHash) {
    return db.prepare('UPDATE users SET password_hash = ? WHERE email = ?').run(passwordHash, email).changes === 1;
  },
  async deleteUser(id) {
    return db.transaction(() => {
      const user = db.prepare('SELECT id, email, role, active, college_id FROM users WHERE id = ?').get(id);
      if (!user) return false;
      if (user.role === 'admin' && user.active &&
          db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1 AND college_id IS ?").get(user.college_id).n <= 1) return false;

      db.prepare('DELETE FROM auth_challenges WHERE email = ?').run(user.email);
      db.prepare('DELETE FROM reports WHERE student_id = ?').run(id);
      db.prepare('DELETE FROM outbox WHERE user_id = ? OR recipient = ?').run(id, user.email);
      return db.prepare('DELETE FROM users WHERE id = ?').run(id).changes === 1;
    })();
  },

  // =============== doubts (Person 1) ===============
  async createDoubt(d) {
    const row = {
      id: d.id || nid('d'), student_id: d.student_id, question: d.question, has_image: d.has_image ? 1 : 0, language: d.language || null,
      subject: d.subject || null, topic: d.topic || null, ai_answer: d.ai_answer || null, follow_up_tip: d.follow_up_tip || null,
      confidence: d.confidence ?? null, status: d.status || 'ai', escalated_reason: d.escalated_reason || null,
      professor_id: d.professor_id || null, created_at: d.created_at || now(),
    };
    db.prepare(`INSERT INTO doubts (id,student_id,question,has_image,language,subject,topic,ai_answer,follow_up_tip,confidence,status,escalated_reason,professor_id,created_at)
      VALUES (@id,@student_id,@question,@has_image,@language,@subject,@topic,@ai_answer,@follow_up_tip,@confidence,@status,@escalated_reason,@professor_id,@created_at)`).run(row);
    return this.getDoubt(row.id);
  },
  async getDoubt(id) { return doubtOut(db.prepare('SELECT * FROM doubts WHERE id = ?').get(id)); },
  async updateDoubt(id, patch) {
    patchRow('doubts', id, patch, ['status', 'escalated_reason', 'professor_id', 'ai_answer', 'topic', 'subject']);
    return this.getDoubt(id);
  },
  async listDoubtsByStudent(studentId) {
    return db.prepare('SELECT * FROM doubts WHERE student_id = ? ORDER BY created_at ASC').all(studentId).map(doubtOut);
  },
  // professor inbox: assigned to me, or not assigned to anyone yet
  async listDoubtInbox(professorId, status = 'escalated') {
    return db.prepare(`SELECT d.* FROM doubts d JOIN users student ON student.id=d.student_id
      JOIN users professor ON professor.id=?
      WHERE d.status = ? AND (d.professor_id = ? OR d.professor_id IS NULL)
      AND student.college_id IS NOT NULL AND student.college_id=professor.college_id
      ORDER BY d.created_at ASC`).all(professorId, status, professorId).map(doubtOut);
  },
  async countOpenForProfessor(professorId) {
    return db.prepare("SELECT COUNT(*) AS n FROM doubts WHERE professor_id = ? AND status = 'escalated'").get(professorId).n;
  },
  async addReply(r) {
    const row = { id: nid('r'), doubt_id: r.doubt_id, sender_id: r.sender_id, message: r.message, created_at: now() };
    db.prepare('INSERT INTO doubt_replies (id,doubt_id,sender_id,message,created_at) VALUES (@id,@doubt_id,@sender_id,@message,@created_at)').run(row);
    return row;
  },
  async listReplies(doubtId) {
    return db.prepare(`SELECT r.*, u.name AS sender_name FROM doubt_replies r JOIN users u ON u.id = r.sender_id
      WHERE r.doubt_id = ? ORDER BY r.created_at ASC`).all(doubtId);
  },

  // =============== quizzes ===============
  async createQuiz(q) {
    const row = {
      id: q.id || nid('q'), created_by: q.created_by || null, title: q.title, subject: q.subject || null, topic: q.topic || null,
      difficulty: q.difficulty || null, language: q.language || null, questions: JSON.stringify(q.questions), created_at: q.created_at || now(),
    };
    db.prepare(`INSERT INTO quizzes (id,created_by,title,subject,topic,difficulty,language,questions,created_at)
      VALUES (@id,@created_by,@title,@subject,@topic,@difficulty,@language,@questions,@created_at)`).run(row);
    return this.getQuiz(row.id);
  },
  async getQuiz(id) { return quizOut(db.prepare('SELECT * FROM quizzes WHERE id = ?').get(id)); },
  async saveAttempt(a) {
    const row = {
      id: nid('a'), quiz_id: a.quiz_id, student_id: a.student_id, score: a.score, total: a.total, percent: a.percent,
      topic_results: JSON.stringify(a.topic_results || {}), created_at: a.created_at || now(),
    };
    db.prepare(`INSERT INTO quiz_attempts (id,quiz_id,student_id,score,total,percent,topic_results,created_at)
      VALUES (@id,@quiz_id,@student_id,@score,@total,@percent,@topic_results,@created_at)`).run(row);
    return attemptOut(row);
  },
  async listAttemptsByStudent(studentId) {
    return db.prepare('SELECT * FROM quiz_attempts WHERE student_id = ? ORDER BY created_at ASC').all(studentId).map(attemptOut);
  },

  // =============== study plans ===============
  async saveStudyPlan(p) {
    const id = nid('sp'); const created_at = now();
    const data = { student_id: p.student_id, subjects: p.subjects, daily_hours: p.daily_hours, language: p.language, plan: p.plan };
    db.prepare(`INSERT INTO study_plans (student_id,id,data,created_at) VALUES (?,?,?,?)
      ON CONFLICT(student_id) DO UPDATE SET id = excluded.id, data = excluded.data, created_at = excluded.created_at`)
      .run(p.student_id, id, JSON.stringify(data), created_at);
    return { id, created_at, ...data };
  },
  async getStudyPlan(studentId) {
    const r = db.prepare('SELECT * FROM study_plans WHERE student_id = ?').get(studentId);
    return r ? { id: r.id, created_at: r.created_at, ...parse(r.data, {}) } : null;
  },

  // =============== career roadmaps ===============
  async saveCareerRoadmap(p) {
    const id = nid('cr'); const created_at = now();
    const data = {
      student_id: p.student_id,
      profile: p.profile,
      language: p.language,
      roadmap: p.roadmap,
    };
    db.prepare(`INSERT INTO career_roadmaps (student_id,id,data,created_at) VALUES (?,?,?,?)
      ON CONFLICT(student_id) DO UPDATE SET id = excluded.id, data = excluded.data, created_at = excluded.created_at`)
      .run(p.student_id, id, JSON.stringify(data), created_at);
    return { id, created_at, ...data };
  },
  async getCareerRoadmap(studentId) {
    const r = db.prepare('SELECT * FROM career_roadmaps WHERE student_id = ?').get(studentId);
    return r ? { id: r.id, created_at: r.created_at, ...parse(r.data, {}) } : null;
  },

  // =============== notifications ===============
  async addNotification(n) {
    const row = { id: nid('n'), user_id: n.user_id, type: n.type || null, message: n.message, ref_id: n.ref_id || null, created_at: now() };
    db.prepare('INSERT INTO notifications (id,user_id,type,message,ref_id,read,created_at) VALUES (@id,@user_id,@type,@message,@ref_id,0,@created_at)').run(row);
    return noteOut({ ...row, read: 0 });
  },
  async listNotifications(userId) {
    return db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 50').all(userId).map(noteOut);
  },
  async markNotificationsRead(userId) {
    return db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ? AND read = 0').run(userId).changes;
  },

  // =============== parent links ===============
  async createLink(parent_id, student_id, status = 'pending') {
    const row = { id: nid('pl'), parent_id, student_id, status, created_at: now() };
    db.prepare('INSERT INTO parent_links (id,parent_id,student_id,status,created_at) VALUES (@id,@parent_id,@student_id,@status,@created_at)').run(row);
    return row;
  },
  async getLink(id) { return db.prepare('SELECT * FROM parent_links WHERE id = ?').get(id) || null; },
  async findLink(parent_id, student_id) {
    return db.prepare('SELECT * FROM parent_links WHERE parent_id = ? AND student_id = ?').get(parent_id, student_id) || null;
  },
  async setLinkStatus(id, status) { db.prepare('UPDATE parent_links SET status = ? WHERE id = ?').run(status, id); return this.getLink(id); },
  async isApprovedLink(parent_id, student_id) {
    return !!db.prepare(`SELECT 1 FROM parent_links l JOIN users p ON p.id=l.parent_id JOIN users s ON s.id=l.student_id
      WHERE l.parent_id = ? AND l.student_id = ? AND l.status = 'approved'
      AND p.college_id IS NOT NULL AND p.college_id=s.college_id`).get(parent_id, student_id);
  },
  async listApprovedChildren(parent_id) {
    return db.prepare(`SELECT u.* FROM parent_links l JOIN users u ON u.id = l.student_id
      JOIN users p ON p.id=l.parent_id
      WHERE l.parent_id = ? AND l.status = 'approved' AND p.college_id IS NOT NULL
      AND p.college_id=u.college_id ORDER BY u.name`).all(parent_id).map((r) => userOut(r));
  },
  async listPendingLinksForStudent(student_id) {
    return db.prepare(`SELECT l.id, l.created_at, u.name AS parent_name, u.email AS parent_email FROM parent_links l
      JOIN users u ON u.id = l.parent_id JOIN users s ON s.id=l.student_id
      WHERE l.student_id = ? AND l.status = 'pending' AND s.college_id IS NOT NULL
      AND u.college_id=s.college_id ORDER BY l.created_at DESC`).all(student_id);
  },
  async listApprovedLinksAll() {
    return db.prepare(`SELECT l.parent_id,l.student_id FROM parent_links l JOIN users p ON p.id=l.parent_id
      JOIN users s ON s.id=l.student_id WHERE l.status = 'approved' AND p.college_id IS NOT NULL
      AND p.college_id=s.college_id`).all();
  },
  async listApprovedLinksForStudent(student_id) {
    return db.prepare(`SELECT l.id,l.parent_id,l.student_id,u.name AS parent_name
      FROM parent_links l JOIN users u ON u.id=l.parent_id JOIN users s ON s.id=l.student_id
      WHERE l.student_id=? AND l.status='approved' AND s.college_id IS NOT NULL
      AND u.college_id=s.college_id ORDER BY u.name`).all(student_id);
  },
  async getParentSharingPreferences(parent_id, student_id) {
    return db.prepare('SELECT * FROM parent_message_preferences WHERE parent_id=? AND student_id=?').get(parent_id, student_id) || null;
  },
  async setParentSharingPreferences(parent_id, student_id, preferences) {
    const updated_at = now();
    db.prepare(`INSERT INTO parent_message_preferences
      (parent_id,student_id,fees_enabled,fee_portal_access_enabled,updated_at)
      VALUES (@parent_id,@student_id,@fees_enabled,@fee_portal_access_enabled,@updated_at)
      ON CONFLICT(parent_id,student_id) DO UPDATE SET
      fees_enabled=excluded.fees_enabled,fee_portal_access_enabled=excluded.fee_portal_access_enabled,updated_at=excluded.updated_at`)
      .run({
        parent_id, student_id,
        fees_enabled: preferences.fees_enabled ? 1 : 0,
        fee_portal_access_enabled: preferences.fee_portal_access_enabled ? 1 : 0, updated_at,
      });
    return this.getParentSharingPreferences(parent_id, student_id);
  },
  async listParentSharingPreferences(student_id) {
    return db.prepare(`SELECT l.id,l.parent_id,u.name AS parent_name,
      COALESCE(p.fees_enabled,0) AS fees_enabled,
      COALESCE(p.fee_portal_access_enabled,0) AS fee_portal_access_enabled
      FROM parent_links l JOIN users u ON u.id=l.parent_id
      JOIN users s ON s.id=l.student_id
      LEFT JOIN parent_message_preferences p ON p.parent_id=l.parent_id AND p.student_id=l.student_id
      WHERE l.student_id=? AND l.status='approved' AND s.college_id IS NOT NULL
      AND u.college_id=s.college_id ORDER BY u.name`).all(student_id).map((row) => ({
      ...row, fees_enabled: !!row.fees_enabled,
      fee_portal_access_enabled: !!row.fee_portal_access_enabled,
    }));
  },
  async listApprovedParentsForPreference(student_id, preference) {
    const preferenceColumns = { fees_enabled: true, fee_portal_access_enabled: true };
    if (!preferenceColumns[preference]) throw new Error('Unsupported parent message preference');
    return db.prepare(`SELECT u.id,u.name,u.language FROM parent_links l
      JOIN users u ON u.id=l.parent_id
      JOIN parent_message_preferences p ON p.parent_id=l.parent_id AND p.student_id=l.student_id
      WHERE l.student_id=? AND l.status='approved' AND p.${preference}=1 ORDER BY u.name`).all(student_id);
  },

  // =============== classes ===============
  async createClass(c) {
    const row = { id: nid('c'), professor_id: c.professor_id, title: c.title, subject: c.subject, join_code: uniqueCode('classes', 'join_code'), created_at: now() };
    if (c.join_code) row.join_code = c.join_code.toUpperCase();
    db.prepare('INSERT INTO classes (id,professor_id,title,subject,join_code,created_at) VALUES (@id,@professor_id,@title,@subject,@join_code,@created_at)').run(row);
    return row;
  },
  async getClass(id) { return db.prepare('SELECT * FROM classes WHERE id = ?').get(id) || null; },
  async getClassByCode(code) { return db.prepare('SELECT * FROM classes WHERE join_code = ?').get(String(code).toUpperCase()) || null; },
  async listClassesByProfessor(professorId) {
    return db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM enrollments e WHERE e.class_id = c.id) AS student_count
      FROM classes c WHERE c.professor_id = ? ORDER BY c.created_at DESC`).all(professorId);
  },
  async listClassesByStudent(studentId) {
    return db.prepare(`SELECT c.*, u.name AS professor_name FROM enrollments e JOIN classes c ON c.id = e.class_id
      JOIN users u ON u.id = c.professor_id JOIN users s ON s.id=e.student_id
      WHERE e.student_id = ? AND s.college_id IS NOT NULL AND u.college_id=s.college_id ORDER BY e.joined_at DESC`).all(studentId);
  },
  async enroll(class_id, student_id) {
    return db.prepare('INSERT OR IGNORE INTO enrollments (class_id,student_id,joined_at) VALUES (?,?,?)').run(class_id, student_id, now()).changes === 1;
  },
  async isEnrolled(class_id, student_id) {
    return !!db.prepare(`SELECT 1 FROM enrollments e JOIN classes c ON c.id=e.class_id
      JOIN users professor ON professor.id=c.professor_id JOIN users student ON student.id=e.student_id
      WHERE e.class_id=? AND e.student_id=? AND student.college_id IS NOT NULL
      AND professor.college_id=student.college_id`).get(class_id, student_id);
  },
  async listClassStudents(class_id) {
    return db.prepare(`SELECT u.id, u.name, u.language FROM enrollments e JOIN users u ON u.id = e.student_id
      JOIN classes c ON c.id=e.class_id JOIN users professor ON professor.id=c.professor_id
      WHERE e.class_id = ? AND u.college_id IS NOT NULL AND professor.college_id=u.college_id ORDER BY u.name`).all(class_id);
  },
  async professorHasStudent(professorId, studentId) {
    return !!db.prepare(`SELECT 1 FROM enrollments e JOIN classes c ON c.id = e.class_id
      JOIN users professor ON professor.id=c.professor_id JOIN users student ON student.id=e.student_id
      WHERE c.professor_id = ? AND e.student_id = ? AND professor.college_id IS NOT NULL
      AND professor.college_id=student.college_id`).get(professorId, studentId);
  },
  async addMaterial(m) {
    const row = { id: nid('m'), class_id: m.class_id, title: m.title, type: m.type, url: m.url, created_at: m.created_at || now() };
    db.prepare('INSERT INTO materials (id,class_id,title,type,url,created_at) VALUES (@id,@class_id,@title,@type,@url,@created_at)').run(row);
    return row;
  },
  async listMaterials(class_id) { return db.prepare('SELECT * FROM materials WHERE class_id = ? ORDER BY created_at DESC').all(class_id); },

  // =============== class policies, assignments and attendance ===============
  async addClassRule(rule) {
    const row = { id: nid('rule'), class_id: rule.class_id, title: rule.title, details: rule.details, created_at: now() };
    db.prepare('INSERT INTO class_rules (id,class_id,title,details,created_at) VALUES (@id,@class_id,@title,@details,@created_at)').run(row);
    return row;
  },
  async listClassRules(class_id, student_id = null) {
    const hasStudent = student_id !== null;
    return db.prepare(`SELECT r.*,
      ${hasStudent
        ? 'EXISTS(SELECT 1 FROM rule_acknowledgements a WHERE a.rule_id = r.id AND a.student_id = @student_id)'
        : '0'} AS acknowledged,
      ${hasStudent ? 'NULL' : '(SELECT COUNT(*) FROM rule_acknowledgements a WHERE a.rule_id = r.id)'} AS acknowledgement_count,
      ${hasStudent ? 'NULL' : '(SELECT COUNT(*) FROM enrollments e WHERE e.class_id = r.class_id)'} AS student_count
      FROM class_rules r WHERE r.class_id = @class_id ORDER BY r.created_at DESC`)
      .all(hasStudent ? { class_id, student_id } : { class_id }).map((row) => ({ ...row, acknowledged: !!row.acknowledged }));
  },
  async acknowledgeClassRule(rule_id, student_id) {
    return db.prepare('INSERT OR IGNORE INTO rule_acknowledgements (rule_id,student_id,acknowledged_at) VALUES (?,?,?)')
      .run(rule_id, student_id, now()).changes === 1;
  },
  async getClassRule(id) { return db.prepare('SELECT * FROM class_rules WHERE id = ?').get(id) || null; },
  async createAssignment(assignment) {
    const row = { id: nid('as'), class_id: assignment.class_id, title: assignment.title, instructions: assignment.instructions, due_at: assignment.due_at, created_at: now() };
    db.prepare('INSERT INTO assignments (id,class_id,title,instructions,due_at,created_at) VALUES (@id,@class_id,@title,@instructions,@due_at,@created_at)').run(row);
    return row;
  },
  async getAssignment(id) { return db.prepare('SELECT * FROM assignments WHERE id = ?').get(id) || null; },
  async listAssignments(class_id, student_id = null) {
    const hasStudent = student_id !== null;
    return db.prepare(`SELECT a.*${hasStudent ? ', s.response AS submission_response, s.submitted_at, s.grade, s.feedback, s.graded_at' : ''}
      FROM assignments a ${hasStudent ? 'LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = @student_id' : ''}
      WHERE a.class_id = @class_id ORDER BY a.due_at ASC`)
      .all(hasStudent ? { class_id, student_id } : { class_id });
  },
  async saveAssignmentSubmission(submission) {
    const submitted_at = now();
    db.prepare(`INSERT INTO assignment_submissions (assignment_id,student_id,response,submitted_at)
      VALUES (@assignment_id,@student_id,@response,@submitted_at)
      ON CONFLICT(assignment_id,student_id) DO UPDATE SET response=excluded.response, submitted_at=excluded.submitted_at, grade=NULL, feedback=NULL, graded_at=NULL`)
      .run({ ...submission, submitted_at });
    return db.prepare('SELECT * FROM assignment_submissions WHERE assignment_id = ? AND student_id = ?')
      .get(submission.assignment_id, submission.student_id);
  },
  async listAssignmentSubmissions(assignment_id) {
    return db.prepare(`SELECT s.assignment_id,s.student_id,u.name AS student_name,s.response,s.submitted_at,s.grade,s.feedback,s.graded_at
      FROM assignment_submissions s JOIN users u ON u.id=s.student_id WHERE s.assignment_id=? ORDER BY s.submitted_at`)
      .all(assignment_id);
  },
  async gradeAssignment(assignment_id, student_id, grade, feedback) {
    const result = db.prepare(`UPDATE assignment_submissions SET grade=?,feedback=?,graded_at=?
      WHERE assignment_id=? AND student_id=?`).run(grade, feedback, now(), assignment_id, student_id);
    return result.changes ? db.prepare('SELECT * FROM assignment_submissions WHERE assignment_id=? AND student_id=?').get(assignment_id, student_id) : null;
  },
  async recordAttendance(record) {
    const updated_at = now();
    db.prepare(`INSERT INTO attendance (class_id,student_id,attendance_date,status,recorded_by,updated_at)
      VALUES (@class_id,@student_id,@attendance_date,@status,@recorded_by,@updated_at)
      ON CONFLICT(class_id,student_id,attendance_date) DO UPDATE SET status=excluded.status,recorded_by=excluded.recorded_by,updated_at=excluded.updated_at`)
      .run({ ...record, updated_at });
    return db.prepare('SELECT * FROM attendance WHERE class_id=? AND student_id=? AND attendance_date=?')
      .get(record.class_id, record.student_id, record.attendance_date);
  },
  async listAttendance(class_id, attendance_date = null, student_id = null) {
    const clauses = ['class_id = @class_id'];
    const params = { class_id };
    if (attendance_date) { clauses.push('attendance_date = @attendance_date'); params.attendance_date = attendance_date; }
    if (student_id) { clauses.push('student_id = @student_id'); params.student_id = student_id; }
    return db.prepare(`SELECT a.*,u.name AS student_name FROM attendance a JOIN users u ON u.id=a.student_id
      WHERE ${clauses.join(' AND ')} ORDER BY a.attendance_date DESC,u.name`).all(params);
  },

  // =============== college cohorts ===============
  async createCohort(cohort) {
    const row = { id: nid('co'), name: cohort.name, department: cohort.department, academic_year: cohort.academic_year, created_by: cohort.created_by, created_at: now() };
    db.prepare(`INSERT INTO cohorts (id,name,department,academic_year,created_by,created_at)
      VALUES (@id,@name,@department,@academic_year,@created_by,@created_at)`).run(row);
    return row;
  },
  async getCohort(id) { return db.prepare('SELECT * FROM cohorts WHERE id=?').get(id) || null; },
  async getCohortByName(name) { return db.prepare('SELECT * FROM cohorts WHERE name=? COLLATE NOCASE').get(name) || null; },
  async listCohorts() {
    return db.prepare(`SELECT c.*,(SELECT COUNT(*) FROM cohort_students s WHERE s.cohort_id=c.id) AS student_count
      FROM cohorts c ORDER BY c.name`).all();
  },
  async listStudentsForAdmin() {
    return db.prepare("SELECT id,name,email,grade FROM users WHERE role='student' ORDER BY name").all();
  },
  async listCohortStudents(cohort_id) {
    return db.prepare(`SELECT u.id,u.name,u.grade FROM cohort_students cs JOIN users u ON u.id=cs.student_id
      WHERE cs.cohort_id=? ORDER BY u.name`).all(cohort_id);
  },
  async addStudentToCohort(cohort_id, student_id, added_by) {
    return db.prepare(`INSERT OR IGNORE INTO cohort_students (cohort_id,student_id,added_by,added_at)
      VALUES (?,?,?,?)`).run(cohort_id, student_id, added_by, now()).changes === 1;
  },
  async removeStudentFromCohort(cohort_id, student_id) {
    return db.prepare('DELETE FROM cohort_students WHERE cohort_id=? AND student_id=?').run(cohort_id, student_id).changes === 1;
  },
  async createCohortAnnouncement(announcement) {
    const row = { id: nid('ca'), ...announcement, created_at: now() };
    db.prepare(`INSERT INTO cohort_announcements (id,cohort_id,author_id,title,message,created_at)
      VALUES (@id,@cohort_id,@author_id,@title,@message,@created_at)`).run(row);
    return row;
  },

  // =============== fee dues and receipts ===============
  async createFeeRecord(fee) {
    const created_at = now();
    const row = {
      id: nid('fee'), student_id: fee.student_id, description: fee.description, amount_paise: fee.amount_paise,
      currency: 'INR', due_date: fee.due_date, status: 'due', receipt_number: null, received_at: null,
      created_by: fee.created_by, created_at, updated_at: created_at,
    };
    db.prepare(`INSERT INTO fee_records
      (id,student_id,description,amount_paise,currency,due_date,status,receipt_number,received_at,created_by,created_at,updated_at)
      VALUES (@id,@student_id,@description,@amount_paise,@currency,@due_date,@status,@receipt_number,@received_at,@created_by,@created_at,@updated_at)`).run(row);
    return row;
  },
  async getFeeRecord(id) { return db.prepare('SELECT * FROM fee_records WHERE id=?').get(id) || null; },
  async listFeeRecordsForAdmin() {
    return db.prepare(`SELECT f.*,u.name AS student_name,u.email AS student_email
      FROM fee_records f JOIN users u ON u.id=f.student_id ORDER BY f.due_date DESC,f.created_at DESC`).all();
  },
  async listFeeRecordsForStudent(student_id) {
    return db.prepare('SELECT * FROM fee_records WHERE student_id=? ORDER BY due_date DESC,created_at DESC').all(student_id);
  },
  async listDueFeeRecords(before_date) {
    return db.prepare(`SELECT f.*,u.name AS student_name,u.language AS student_language
      FROM fee_records f JOIN users u ON u.id=f.student_id
      WHERE f.status='due' AND f.due_date<=? ORDER BY f.due_date`).all(before_date);
  },
  async markFeeReceived(id, receipt_number, received_at) {
    const result = db.prepare(`UPDATE fee_records SET status='paid',receipt_number=?,received_at=?,updated_at=?
      WHERE id=? AND status='due'`).run(receipt_number, received_at, now(), id);
    return result.changes ? this.getFeeRecord(id) : null;
  },

  // =============== professor review metrics ===============
  async listProfessorActivityMetrics() {
    return db.prepare(`SELECT u.id,u.name,u.subjects,
      (SELECT COUNT(*) FROM classes c WHERE c.professor_id=u.id) AS class_count,
      (SELECT COUNT(DISTINCT e.student_id) FROM enrollments e JOIN classes c ON c.id=e.class_id WHERE c.professor_id=u.id) AS student_count,
      (SELECT COUNT(*) FROM materials m JOIN classes c ON c.id=m.class_id WHERE c.professor_id=u.id) AS resources_shared,
      (SELECT COUNT(*) FROM assignments a JOIN classes c ON c.id=a.class_id WHERE c.professor_id=u.id) AS assignments_created,
      (SELECT COUNT(*) FROM assignment_submissions s JOIN assignments a ON a.id=s.assignment_id
        JOIN classes c ON c.id=a.class_id WHERE c.professor_id=u.id AND s.graded_at IS NOT NULL) AS submissions_graded,
      (SELECT AVG(s.grade) FROM assignment_submissions s JOIN assignments a ON a.id=s.assignment_id
        JOIN classes c ON c.id=a.class_id WHERE c.professor_id=u.id AND s.grade IS NOT NULL) AS average_assignment_grade,
      (SELECT COUNT(*) FROM attendance a JOIN classes c ON c.id=a.class_id WHERE c.professor_id=u.id) AS attendance_records,
      (SELECT COUNT(DISTINCT r.doubt_id) FROM doubt_replies r JOIN doubts d ON d.id=r.doubt_id
        WHERE d.professor_id=u.id AND r.sender_id=u.id) AS doubts_answered,
      (SELECT AVG((julianday(reply.created_at)-julianday(d.created_at))*1440)
        FROM doubts d JOIN (
          SELECT doubt_id,MIN(created_at) AS created_at FROM doubt_replies WHERE sender_id=u.id GROUP BY doubt_id
        ) reply ON reply.doubt_id=d.id
        WHERE d.professor_id=u.id AND julianday(reply.created_at)>=julianday(d.created_at)) AS average_doubt_response_minutes,
      (SELECT AVG(a.percent) FROM quiz_attempts a WHERE a.student_id IN (
        SELECT DISTINCT e.student_id FROM enrollments e JOIN classes c ON c.id=e.class_id WHERE c.professor_id=u.id
      )) AS student_average_quiz_percent
      FROM users u WHERE u.role='professor' ORDER BY u.name`).all();
  },

  // =============== student safety reports ===============
  async createSafetyReport(report) {
    const row = {
      id: nid('sr'), reporter_id: report.reporter_id, class_id: report.class_id || null,
      category: report.category, details: report.details, status: 'open', created_at: now(), updated_at: now(), reviewed_by: null,
    };
    db.prepare(`INSERT INTO safety_reports (id,reporter_id,class_id,category,details,status,created_at,updated_at,reviewed_by)
      VALUES (@id,@reporter_id,@class_id,@category,@details,@status,@created_at,@updated_at,@reviewed_by)`).run(row);
    return row;
  },
  async listSafetyReportsByStudent(student_id) {
    return db.prepare(`SELECT r.id,r.class_id,c.title AS class_title,r.category,r.details,r.status,r.created_at,r.updated_at
      FROM safety_reports r LEFT JOIN classes c ON c.id=r.class_id
      WHERE r.reporter_id=? ORDER BY r.created_at DESC`).all(student_id);
  },
  async listSafetyReportsForProfessor(professor_id) {
    return db.prepare(`SELECT r.id,r.class_id,c.title AS class_title,r.category,r.details,r.status,r.created_at,r.updated_at
      FROM safety_reports r JOIN classes c ON c.id=r.class_id
      WHERE c.professor_id=? ORDER BY r.created_at DESC`).all(professor_id);
  },
  async listAllSafetyReports() {
    return db.prepare(`SELECT r.id,r.reporter_id,u.name AS reporter_name,r.class_id,c.title AS class_title,
      r.category,r.details,r.status,r.created_at,r.updated_at
      FROM safety_reports r JOIN users u ON u.id=r.reporter_id LEFT JOIN classes c ON c.id=r.class_id
      ORDER BY r.created_at DESC`).all();
  },
  async listSafetyReportsForCollege(collegeId) {
    return db.prepare(`SELECT r.id,r.reporter_id,u.name AS reporter_name,r.class_id,c.title AS class_title,
      r.category,r.details,r.status,r.created_at,r.updated_at
      FROM safety_reports r JOIN users u ON u.id=r.reporter_id LEFT JOIN classes c ON c.id=r.class_id
      WHERE u.college_id=? ORDER BY r.created_at DESC`).all(collegeId);
  },
  async getSafetyReport(id) { return db.prepare('SELECT * FROM safety_reports WHERE id=?').get(id) || null; },
  async updateSafetyReportStatus(id, status, reviewed_by) {
    db.prepare('UPDATE safety_reports SET status=?,reviewed_by=?,updated_at=? WHERE id=?').run(status, reviewed_by, now(), id);
    return this.getSafetyReport(id);
  },

  // =============== college placement status (professors only) ===============
  async listCollegeStudents(collegeId) {
    return db.prepare(`SELECT id, name, email FROM users
      WHERE role = 'student' AND college_id = ? AND active = 1 ORDER BY name`).all(collegeId);
  },
  async listPlacementsByCollege(collegeId) {
    return db.prepare(`SELECT p.*, u.name AS updated_by_name
      FROM placement_records p
      LEFT JOIN users u ON u.id = p.updated_by
      WHERE p.college_id = ?
      ORDER BY p.updated_at DESC, p.created_at DESC`).all(collegeId);
  },
  async getPlacement(id) {
    return db.prepare(`SELECT p.*, u.name AS updated_by_name
      FROM placement_records p
      LEFT JOIN users u ON u.id = p.updated_by
      WHERE p.id = ?`).get(id) || null;
  },
  async createPlacement(record) {
    const ts = now();
    const row = {
      id: nid('plm'),
      college_id: record.college_id,
      student_id: record.student_id || null,
      student_name: record.student_name,
      student_email: record.student_email || null,
      department: record.department,
      graduation_year: record.graduation_year,
      status: record.status,
      company: record.company || null,
      role_title: record.role_title || null,
      package_lpa: record.package_lpa ?? null,
      placed_date: record.placed_date || null,
      notes: record.notes || null,
      updated_by: record.updated_by || null,
      created_at: ts,
      updated_at: ts,
    };
    db.prepare(`INSERT INTO placement_records
      (id,college_id,student_id,student_name,student_email,department,graduation_year,status,company,role_title,package_lpa,placed_date,notes,updated_by,created_at,updated_at)
      VALUES (@id,@college_id,@student_id,@student_name,@student_email,@department,@graduation_year,@status,@company,@role_title,@package_lpa,@placed_date,@notes,@updated_by,@created_at,@updated_at)`).run(row);
    return this.getPlacement(row.id);
  },
  async updatePlacement(id, collegeId, patch) {
    const allowed = ['student_id', 'student_name', 'student_email', 'department', 'graduation_year', 'status', 'company', 'role_title', 'package_lpa', 'placed_date', 'notes', 'updated_by'];
    const keys = Object.keys(patch).filter((k) => allowed.includes(k));
    if (!keys.length) return this.getPlacement(id);
    const set = [...keys.map((k) => `${k} = @${k}`), 'updated_at = @updated_at'].join(', ');
    const params = { id, college_id: collegeId, updated_at: now() };
    for (const k of keys) params[k] = patch[k];
    const result = db.prepare(`UPDATE placement_records SET ${set} WHERE id = @id AND college_id = @college_id`).run(params);
    return result.changes ? this.getPlacement(id) : null;
  },
  async deletePlacement(id, collegeId) {
    return db.prepare('DELETE FROM placement_records WHERE id = ? AND college_id = ?').run(id, collegeId).changes > 0;
  },

  // =============== automation ===============
  async saveReport(r) {
    const row = { id: nid('rp'), student_id: r.student_id, language: r.language, text: r.text, created_at: now() };
    db.prepare('INSERT INTO reports (id,student_id,language,text,created_at) VALUES (@id,@student_id,@language,@text,@created_at)').run(row);
    return row;
  },
  async getLatestReport(studentId, language, maxAgeHours) {
    const r = db.prepare('SELECT * FROM reports WHERE student_id = ? AND language = ? ORDER BY created_at DESC LIMIT 1').get(studentId, language);
    if (!r) return null;
    return Date.now() - new Date(r.created_at).getTime() <= maxAgeHours * 3600 * 1000 ? r : null;
  },
  async addOutbox(o) {
    const row = { id: nid('ob'), user_id: o.user_id || null, channel: o.channel, recipient: o.recipient || null, subject: o.subject || null,
      body: o.body, status: o.status, error: o.error || null, created_at: now() };
    db.prepare(`INSERT INTO outbox (id,user_id,channel,recipient,subject,body,status,error,created_at)
      VALUES (@id,@user_id,@channel,@recipient,@subject,@body,@status,@error,@created_at)`).run(row);
    return row;
  },
  async listOutbox(limit = 50) { return db.prepare('SELECT * FROM outbox ORDER BY created_at DESC, rowid DESC LIMIT ?').all(limit); },
  // true = first time this key is used (go ahead and send); false = already done
  async claimAutomationKey(key) {
    return db.prepare('INSERT OR IGNORE INTO automation_keys (key,created_at) VALUES (?,?)').run(key, now()).changes === 1;
  },
  async listStudentReports(collegeId = null) {
    const where = collegeId ? "u.role = 'student' AND u.college_id = ?" : "u.role = 'student'";
    const params = collegeId ? [collegeId] : [];
    return db.prepare(`SELECT
        u.id, u.name, u.email, u.active, u.college_id, u.created_at,
        c.name AS college_name,
        (SELECT COUNT(*) FROM quiz_attempts q WHERE q.student_id = u.id) AS quiz_attempts,
        (SELECT ROUND(AVG(q.percent), 1) FROM quiz_attempts q WHERE q.student_id = u.id) AS avg_quiz_percent,
        (SELECT COUNT(*) FROM doubts d WHERE d.student_id = u.id) AS doubts_count,
        (SELECT COUNT(*) FROM doubts d WHERE d.student_id = u.id AND d.status = 'escalated') AS doubts_escalated,
        (SELECT COUNT(*) FROM doubts d WHERE d.student_id = u.id AND d.status = 'resolved') AS doubts_resolved,
        (SELECT COUNT(*) FROM enrollments e WHERE e.student_id = u.id) AS classes_count,
        (SELECT COUNT(*) FROM attendance a WHERE a.student_id = u.id AND a.status IN ('present','late')) AS attendance_present,
        (SELECT COUNT(*) FROM attendance a WHERE a.student_id = u.id) AS attendance_total,
        (SELECT COUNT(*) FROM safety_reports sr WHERE sr.reporter_id = u.id) AS safety_reports_count,
        (SELECT r.text FROM reports r WHERE r.student_id = u.id ORDER BY r.created_at DESC LIMIT 1) AS latest_report_text,
        (SELECT r.created_at FROM reports r WHERE r.student_id = u.id ORDER BY r.created_at DESC LIMIT 1) AS latest_report_date
      FROM users u
      LEFT JOIN colleges c ON c.id = u.college_id
      WHERE ${where}
      ORDER BY u.name COLLATE NOCASE ASC`).all(...params);
  },
  async stats() {
    const n = (sql) => db.prepare(sql).get().n;
    return {
      users: await this.countUsers(),
      doubts: n('SELECT COUNT(*) AS n FROM doubts'),
      doubts_escalated: n("SELECT COUNT(*) AS n FROM doubts WHERE status = 'escalated'"),
      doubts_resolved: n("SELECT COUNT(*) AS n FROM doubts WHERE status = 'resolved'"),
      quiz_attempts: n('SELECT COUNT(*) AS n FROM quiz_attempts'),
      classes: n('SELECT COUNT(*) AS n FROM classes'),
      messages_sent: n("SELECT COUNT(*) AS n FROM outbox WHERE status != 'failed'"),
    };
  },
};
