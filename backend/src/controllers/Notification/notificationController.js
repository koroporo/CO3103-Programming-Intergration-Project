const notificationService = require("../../services/Notification/notificationService");

async function list(req, res) {
  const notifications = await notificationService.list(req.user.id);
  res.json({ notifications });
}

async function create(req, res) {
  const notification = await notificationService.create(req.body);
  res.status(201).json({ notification });
}
async function createSystem(req, res) {
  const notification = await notificationService.createSystem(req.body);
  res.status(201).json({ notification });
}

async function markAsRead(req, res) {
  const notification = await notificationService.markAsRead(
    req.params.id,
    req.user.id
  );

  res.json({
    message: "Notification marked as read",
    notification,
  });
}

async function markAllAsRead(req, res) {
  await notificationService.markAllAsRead(req.user.id);

  res.json({
    message: "All notifications marked as read",
  });
}

module.exports = { list, create, createSystem, markAsRead, markAllAsRead, };
