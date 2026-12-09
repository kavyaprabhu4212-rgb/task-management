const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const {
    getWorkspaces,
    getWorkspaceById,
    createWorkspace,
    addWorkspaceMember
} = require("../controllers/workspaceController");

router.use(authMiddleware);

router.get("/", getWorkspaces);
router.post("/", createWorkspace);
router.get("/:id", getWorkspaceById);
router.post("/:id/members", addWorkspaceMember);

module.exports = router;
