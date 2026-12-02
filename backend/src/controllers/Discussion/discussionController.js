const service = require("../../services/Discussion/discussionService");

async function list(req, res) {
  const data = await service.list(
    req.params.lessonId,
    req.query,
    req.user
  );

  res.json(data);
}

async function get(req, res) {
  const data = await service.get(
    req.params.lessonId,
    req.params.discussionId,
    req.user
  );

  res.json({ data });
}

async function replies(req, res) {
  const data = await service.replies(
    req.params.lessonId,
    req.params.discussionId,
    req.query,
    req.user
  );

  res.json(data);
}

async function create(req, res) {
  const data = await service.create(
    req.params.lessonId,
    req.params.discussionId,
    req.body,
    req.user
  );

  res.status(201).json({ data });
}

async function edit(req, res) {
  const data = await service.edit(
    req.params.lessonId,
    req.params.discussionId,
    req.body,
    req.user
  );

  res.json({ data });
}

async function remove(req, res) {
  await service.remove(
    req.params.lessonId,
    req.params.discussionId,
    req.user
  );

  res.status(204).end();
}

module.exports = {
  list,
  get,
  replies,
  create,
  edit,
  remove,
};