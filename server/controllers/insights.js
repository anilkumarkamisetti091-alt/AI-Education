// Progress, weak areas and alerts for the student dashboard
const { computeInsights } = require('../services/analytics');
const { generateParentReport } = require('../services/report');

// GET /insights/me   (student)
exports.myInsights = async (req, res) => {
  res.json(await computeInsights(req.user.id));
};

// POST /insights/me/report-preview  body: { language? }  (student previews what the parent would receive; handy for demos)
exports.reportPreview = async (req, res) => {
  const report = await generateParentReport(req.user.id, req.body.language || 'en');
  res.json({ report });
};
