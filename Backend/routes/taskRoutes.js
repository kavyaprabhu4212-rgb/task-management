const express = require("express");
const router = express.Router();

const upload = require("../middleware/uploadMiddleware");
const authMiddleware = require("../middleware/authMiddleware");

const {
    createTask,
    getTasks,
    getTaskById,
    updateTask,
    deleteTask,
    uploadTaskAttachment
} = require("../controllers/taskController");

// All task routes require authentication
router.use(authMiddleware);

// Create Task
router.post("/", createTask);

// Get Tasks (admin: all tasks; member: own tasks)
router.get("/", getTasks);

// Get Task By ID (with ownership validation)
router.get("/:id", getTaskById);

// Update Task (with ownership validation)
router.put("/:id", updateTask);

// Delete Task (with ownership validation)
router.delete("/:id", deleteTask);

// Upload Task Attachment (with ownership validation)
router.post(
    "/:id/attachment",
    upload.single("attachment"),
    uploadTaskAttachment
);

module.exports = router;
