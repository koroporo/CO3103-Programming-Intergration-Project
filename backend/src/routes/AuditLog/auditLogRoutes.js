const express = require("express");
const auditLogController = require("../../controllers/AuditLog/auditLogController");
const { authenticate } = require("../../middleware/Authentication/authMiddleware");
const { authorizeRoles } = require("../../middleware/Authentication/roleMiddleware");

const router = express.Router();
router.use(authenticate, authorizeRoles("admin"));

// Audit log là append-only: chỉ có GET và POST, không có PUT/PATCH/DELETE.
router.get("/", auditLogController.list);
router.get("/:id", auditLogController.getById);
router.post("/", auditLogController.create);

module.exports = router;
