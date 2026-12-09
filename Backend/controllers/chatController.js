const mongoose = require("mongoose");
const ChatMessage = require("../models/ChatMessage");
const Workspace = require("../models/Workspace");
const { canAccessWorkspace } = require("./workspaceController");
const { logAudit } = require("../config/logger");

// GET /api/chat/:workspaceId/messages
exports.getWorkspaceMessages = async (req, res, next) => {
    try {
        const { workspaceId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(workspaceId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid Workspace ID"
            });
        }

        const workspace = await Workspace.findById(workspaceId);
        if (!workspace) {
            return res.status(404).json({
                success: false,
                message: "Workspace not found"
            });
        }

        if (!canAccessWorkspace(workspace, req.user)) {
            logAudit({
                level: "warn",
                event: "PERMISSION_DENIED",
                userId: req.user._id,
                workspaceId,
                message: "Unauthorized attempt to read workspace chat messages"
            });
            return res.status(403).json({
                success: false,
                message: "Access denied. You are not a member of this workspace."
            });
        }

        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));

        const messages = await ChatMessage.find({ workspace: workspaceId })
            .populate("sender", "name email role")
            .sort({ createdAt: 1 })
            .limit(limit);

        res.status(200).json({
            success: true,
            workspaceId,
            messages
        });
    } catch (error) {
        next(error);
    }
};
