// GET /notifications  -> latest notifications of the logged-in user (any role)
// (Person 3 owns the final version; this lets the frontend bell work during development)
const store = require('../data/store');

exports.list = async (req, res) => {
  const notifications = (await store.listNotifications(req.user.id)).slice(0, 30);
  res.json({ notifications, unread: notifications.filter((n) => !n.read).length });
};
