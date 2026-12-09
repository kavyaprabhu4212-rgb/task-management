const mongoose = require("mongoose");
const Activity = require("../models/Activity");
const Workspace = require("../models/Workspace");
const { logger, logAudit } = require("../config/logger");

// Helper used by controllers & socketServer to persist and broadcast real-time activities
exports.recordActivity = async ({
    io = null,
    userId,
    workspaceId = null,
    action,
    entityType,
    entityId = null,
    description,
    metadata = {}
}) => {
    try {
        const activity = await Activity.create({
            user: userId,
            workspace: workspaceId,
            action,
            entityType,
            entityId,
            description,
            metadata
        });

        await activity.populate("user", "name email role");

        const payload = {
            _id: activity._id,
            type: activity.action,
            action: activity.action,
            user: activity.user
                ? {
                      _id: activity.user._id,
                      name: activity.user.name,
                      email: activity.user.email,
                      role: activity.user.role
                  }
                : { name: "Unknown" },
            description: activity.description,
            entityType: activity.entityType,
            entityId: activity.entityId,
            workspace: activity.workspace,
            metadata: activity.metadata || {},
            createdAt: activity.createdAt
        };

        if (io) {
            if (workspaceId) {
                io.to(`workspace:${workspaceId}`).emit("activity:new", payload);
            } else {
                // Global/account activities go to the actor's personal room and any joined default workspace
                io.to(`user:${userId}`).emit("activity:new", payload);
            }
        }

        return payload;
    } catch (error) {
        logger.error("Failed to record activity", { error: error.message, action });
        return null;
    }
};

// GET /api/activities?page=1&limit=15&workspaceId=...
exports.getActivities = async (req, res, next) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 15));
        const skip = (page - 1) * limit;
        const { workspaceId } = req.query;

        let filter = {};

        if (workspaceId) {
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

            const isMember =
                req.user.role === "admin" ||
                String(workspace.owner) === String(req.user._id) ||
                workspace.members.some((m) => String(m) === String(req.user._id));

            if (!isMember) {
                logAudit({
                    level: "warn",
                    event: "PERMISSION_DENIED",
                    userId: req.user._id,
                    workspaceId,
                    message: "Unauthorized attempt to read workspace activities"
                });
                return res.status(403).json({
                    success: false,
                    message: "Access denied to this workspace's activities"
                });
            }

            filter = {
                $or: [
                    { workspace: workspace._id },
                    ...(workspace.isDefault ? [{ workspace: null, user: req.user._id }] : [])
                ]
            };
        } else if (req.user.role !== "admin") {
            const userWorkspaces = await Workspace.find({
                $or: [{ owner: req.user._id }, { members: req.user._id }]
            }).select("_id");
            const workspaceIds = userWorkspaces.map((w) => w._id);

            filter = {
                $or: [
                    { workspace: { $in: workspaceIds } },
                    { user: req.user._id }
                ]
            };
        }

        const [activities, total] = await Promise.all([
            Activity.find(filter)
                .populate("user", "name email role")
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            Activity.countDocuments(filter)
        ]);

        const formatted = activities.map((act) => ({
            _id: act._id,
            type: act.action,
            action: act.action,
            user: act.user || { name: "Unknown" },
            description: act.description,
            entityType: act.entityType,
            entityId: act.entityId,
            workspace: act.workspace,
            metadata: act.metadata || {},
            createdAt: act.createdAt
        }));

        res.status(200).json({
            success: true,
            page,
            limit,
            total,
            hasMore: skip + formatted.length < total,
            activities: formatted
        });
    } catch (error) {
        next(error);
    }
};
