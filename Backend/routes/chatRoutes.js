const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const { getWorkspaceMessages } = require("../controllers/chatController");

router.use(authMiddleware);

router.get("/:workspaceId/messages", getWorkspaceMessages);

module.exports = router;
