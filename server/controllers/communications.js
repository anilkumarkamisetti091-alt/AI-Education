const store = require('../data/store');
const { httpError } = require('../services/utils');

exports.parentSharing = async (req, res) => {
  res.json({ parent_links: await store.listParentSharingPreferences(req.user.id) });
};

exports.updateParentSharing = async (req, res) => {
  const link = await store.getLink(req.params.id);
  if (!link || link.student_id !== req.user.id || link.status !== 'approved') {
    throw httpError(404, 'Approved parent link not found');
  }
  const { fees_enabled, fee_portal_access_enabled } = req.body;
  if (typeof fees_enabled !== 'boolean' || typeof fee_portal_access_enabled !== 'boolean') {
    throw httpError(400, 'Set fee reminder and fee portal access to true or false');
  }
  const preferences = await store.setParentSharingPreferences(link.parent_id, req.user.id, {
    fees_enabled, fee_portal_access_enabled,
  });
  res.json({
    fees_enabled: !!preferences.fees_enabled,
    fee_portal_access_enabled: !!preferences.fee_portal_access_enabled,
  });
};
