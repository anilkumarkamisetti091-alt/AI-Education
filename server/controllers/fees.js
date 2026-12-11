const store = require('../data/store');
const { httpError } = require('../services/utils');

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

exports.listAdmin = async (req, res) => res.json({
  fees: await store.listFeeRecordsForAdmin(),
  students: await store.listStudentsForAdmin(),
});

exports.create = async (req, res) => {
  const student = await store.getUser(req.body.student_id);
  if (!student || student.role !== 'student') throw httpError(404, 'Student not found');
  const description = String(req.body.description || '').trim();
  const amount = String(req.body.amount || '').trim();
  const due_date = String(req.body.due_date || '');
  if (!description || description.length > 150) throw httpError(400, 'Fee description must be 1-150 characters');
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
    throw httpError(400, 'Amount must be greater than zero with up to two decimal places (INR)');
  }
  if (!validDate(due_date)) throw httpError(400, 'Due date must be a valid YYYY-MM-DD date');
  const [wholeRupees, paise = ''] = amount.split('.');
  const fee = await store.createFeeRecord({
    student_id: student.id, description, amount_paise: Number(wholeRupees) * 100 + Number(paise.padEnd(2, '0')),
    due_date, created_by: req.user.id,
  });
  await store.addNotification({
    user_id: student.id, type: 'fee_due', message: `A fee due was added: ${description}, due ${due_date}.`, ref_id: fee.id,
  });
  res.status(201).json({ fee });
};

exports.receive = async (req, res) => {
  const fee = await store.getFeeRecord(req.params.id);
  if (!fee) throw httpError(404, 'Fee record not found');
  const receipt_number = String(req.body.receipt_number || '').trim();
  const received_date = String(req.body.received_date || new Date().toISOString().slice(0, 10));
  if (!receipt_number || receipt_number.length > 80) throw httpError(400, 'Receipt number must be 1-80 characters');
  if (!validDate(received_date)) throw httpError(400, 'Receipt date must be a valid YYYY-MM-DD date');
  const updated = await store.markFeeReceived(fee.id, receipt_number, `${received_date}T00:00:00.000Z`);
  if (!updated) throw httpError(409, 'This fee has already been marked as received');
  await store.addNotification({
    user_id: fee.student_id, type: 'fee_receipt', message: `Payment received for ${fee.description}. Receipt ${receipt_number}.`, ref_id: fee.id,
  });
  const parentsWithFeeAccess = await store.listApprovedParentsForPreference(fee.student_id, 'fee_portal_access_enabled');
  for (const parent of parentsWithFeeAccess) {
    await store.addNotification({
      user_id: parent.id, type: 'fee_receipt', message: `A fee payment for ${fee.description} was received. Receipt ${receipt_number}.`, ref_id: fee.id,
    });
  }
  res.json({ fee: updated });
};

exports.mine = async (req, res) => res.json({ fees: await store.listFeeRecordsForStudent(req.user.id), shared: true });

exports.forParent = async (req, res) => {
  const studentId = req.params.id;
  if (!(await store.isApprovedLink(req.user.id, studentId))) throw httpError(403, 'An approved student link is required');
  const preferences = await store.getParentSharingPreferences(req.user.id, studentId);
  if (!preferences?.fee_portal_access_enabled) return res.json({ fees: [], shared: false });
  res.json({ fees: await store.listFeeRecordsForStudent(studentId), shared: true });
};
