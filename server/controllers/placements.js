// College placement status tracking — strictly for verified professors within their own college.
// Students, parents, and admins cannot access these endpoints.
const store = require('../data/store');
const { httpError } = require('../services/utils');

const PLACEMENT_STATUSES = ['placed', 'interviewing', 'offer_pending', 'higher_studies', 'not_placed'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

function summarize(records) {
  const counts = {
    total: records.length,
    placed: 0,
    interviewing: 0,
    offer_pending: 0,
    higher_studies: 0,
    not_placed: 0,
  };
  const packages = [];
  for (const r of records) {
    if (r.status in counts) counts[r.status]++;
    if (r.status === 'placed' && typeof r.package_lpa === 'number' && Number.isFinite(r.package_lpa) && r.package_lpa > 0) {
      packages.push(r.package_lpa);
    }
  }
  const eligible = counts.total - counts.higher_studies;
  const placement_rate = eligible > 0 ? Math.round((counts.placed / eligible) * 100) : 0;
  const average_package_lpa = packages.length
    ? Math.round((packages.reduce((a, b) => a + b, 0) / packages.length) * 100) / 100
    : null;
  const highest_package_lpa = packages.length ? Math.max(...packages) : null;
  return { ...counts, placement_rate, average_package_lpa, highest_package_lpa };
}

async function parsePayload(body, collegeId) {
  let student_id = body.student_id ? String(body.student_id).trim() : null;
  let student_name = String(body.student_name || '').trim().slice(0, 120);
  let student_email = String(body.student_email || '').trim().toLowerCase().slice(0, 180) || null;

  if (student_id) {
    const student = await store.getUser(student_id);
    if (!student || student.role !== 'student' || student.college_id !== collegeId) {
      throw httpError(400, 'Selected student does not belong to your college');
    }
    if (!student_name) student_name = student.name;
    if (!student_email) student_email = student.email;
  }

  if (!student_name) throw httpError(400, 'Student name is required');
  if (student_email && !EMAIL_RE.test(student_email)) throw httpError(400, 'Enter a valid student email address');

  const department = String(body.department || '').trim().slice(0, 80);
  if (!department) throw httpError(400, 'Department is required');

  const graduation_year = String(body.graduation_year || '').trim().slice(0, 9);
  if (!/^\d{4}$/.test(graduation_year)) throw httpError(400, 'Graduation year must be a 4-digit year (e.g. 2026)');

  const status = String(body.status || 'not_placed').trim();
  if (!PLACEMENT_STATUSES.includes(status)) {
    throw httpError(400, `Status must be one of: ${PLACEMENT_STATUSES.join(', ')}`);
  }

  const company = String(body.company || '').trim().slice(0, 120) || null;
  const role_title = String(body.role_title || '').trim().slice(0, 120) || null;

  let package_lpa = null;
  if (body.package_lpa !== undefined && body.package_lpa !== null && String(body.package_lpa).trim() !== '') {
    const num = Number(body.package_lpa);
    if (!Number.isFinite(num) || num < 0 || num > 500) {
      throw httpError(400, 'Package (LPA) must be a number between 0 and 500');
    }
    package_lpa = Math.round(num * 100) / 100;
  }

  let placed_date = String(body.placed_date || '').trim() || null;
  if (placed_date && !validDate(placed_date)) {
    throw httpError(400, 'Placement date must be YYYY-MM-DD');
  }

  const notes = String(body.notes || '').trim().slice(0, 500) || null;

  return {
    student_id,
    student_name,
    student_email,
    department,
    graduation_year,
    status,
    company,
    role_title,
    package_lpa,
    placed_date,
    notes,
  };
}

// GET /placements?status=&department=&year=&q=
exports.list = async (req, res) => {
  const college = await store.getCollege(req.user.college_id);
  const all = await store.listPlacementsByCollege(req.user.college_id);
  const students = await store.listCollegeStudents(req.user.college_id);

  const status = String(req.query.status || '').trim();
  const department = String(req.query.department || '').trim().toLowerCase();
  const year = String(req.query.year || '').trim();
  const q = String(req.query.q || '').trim().toLowerCase();

  const records = all.filter((r) => {
    if (status && status !== 'all' && r.status !== status) return false;
    if (department && department !== 'all' && r.department.toLowerCase() !== department) return false;
    if (year && year !== 'all' && r.graduation_year !== year) return false;
    if (q) {
      const hay = [r.student_name, r.student_email, r.department, r.company, r.role_title, r.notes]
        .filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const departments = [...new Set(all.map((r) => r.department))].sort((a, b) => a.localeCompare(b));
  const years = [...new Set(all.map((r) => r.graduation_year))].sort((a, b) => b.localeCompare(a));

  res.json({
    college: college ? { id: college.id, name: college.name } : null,
    summary: summarize(all),
    records,
    students,
    filters: { departments, years },
  });
};

// POST /placements
exports.create = async (req, res) => {
  const payload = await parsePayload(req.body || {}, req.user.college_id);
  const record = await store.createPlacement({
    ...payload,
    college_id: req.user.college_id,
    updated_by: req.user.id,
  });
  res.status(201).json({ record });
};

// PUT /placements/:id
exports.update = async (req, res) => {
  const existing = await store.getPlacement(req.params.id);
  if (!existing || existing.college_id !== req.user.college_id) {
    throw httpError(404, 'Placement record not found');
  }
  const payload = await parsePayload(req.body || {}, req.user.college_id);
  const record = await store.updatePlacement(req.params.id, req.user.college_id, {
    ...payload,
    updated_by: req.user.id,
  });
  if (!record) throw httpError(404, 'Placement record not found');
  res.json({ record });
};

// DELETE /placements/:id
exports.remove = async (req, res) => {
  const deleted = await store.deletePlacement(req.params.id, req.user.college_id);
  if (!deleted) throw httpError(404, 'Placement record not found');
  res.status(204).end();
};
