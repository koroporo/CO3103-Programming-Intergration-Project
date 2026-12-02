const router = require("express").Router();
const { authenticate } = require("../../middleware/Authentication/authMiddleware");
const { authorizeRoles } = require("../../middleware/Authentication/roleMiddleware");
const {
  list,
  create,
  createSystem,
  markAllAsRead,
  markAsRead
} = require("../../controllers/Notification/notificationController");

router.get("/get", authenticate, list);

router.post("/post", authenticate, authorizeRoles("admin"), create);

// System notification - does not require admin JWT
router.post("/system-post", createSystem);


//read -> update read_at
router.patch("/:id/read", authenticate, markAsRead);

router.patch("/read-all", authenticate, markAllAsRead);

module.exports = router;
