const mongoose = require("mongoose");
const Notification = require("../models/Notification");
const { logger, logAudit } = require("../config/logger");

// Persist a notification and emit strictly to the recipient's private socket room
exports.createAndEmitNotification = async ({
    io = null,
    recipientId,
    senderId,
    type,
    message,
    relatedTask = null,
    workspaceId = null
}) => {
    try {
        if (!recipientId || !senderId) return null;

        const notification = await Notification.create({
            recipient: recipientId,
            sender: senderId,
            type,
            message,
            relatedTask,
            workspace: workspaceId
        });

        await notification.populate("sender", "name email role");
        if (relatedTask) {
            await notification.populate("relatedTask", "title status priority");
        }

        if (io) {
            io.to(`user:${recipientId}`).emit("notification:new", notification);
        }

        return notification;
    } catch (error) {
        logger.error("Failed to create notification", { error: error.message, type });
        return null;
    }
};

// GET /api/notifications
exports.getNotifications = async (req, res, next) => {
    try {
        const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));

        const notifications = await Notification.find({ recipient: req.user._id })
            .populate("sender", "name email role")
            .populate("relatedTask", "title status priority")
            .sort({ createdAt: -1 })
            .limit(limit);

        const unreadCount = await Notification.countDocuments({
            recipient: req.user._id,
            isRead: false
        });

        res.status(200).json({
            success: true,
            unreadCount,
            notifications
        });
    } catch (error) {
        next(error);
    }
};

// GET /api/notifications/unread-count
exports.getUnreadCount = async (req, res, next) => {
    try {
        const unreadCount = await Notification.countDocuments({
            recipient: req.user._id,
            isRead: false
        });

        res.status(200).json({
            success: true,
            unreadCount
        });
    } catch (error) {
        next(error);
    }
};

// PATCH /api/notifications/:id/read
exports.markAsRead = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid Notification ID"
            });
        }

        const notification = await Notification.findById(id);

        if (!notification) {
            return res.status(404).json({
                success: false,
                message: "Notification not found"
            });
        }

        if (String(notification.recipient) !== String(req.user._id)) {
            logAudit({
                level: "warn",
                event: "PERMISSION_DENIED",
                userId: req.user._id,
                entityId: id,
                message: "User attempted to modify another user's notification"
            });
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only manage your own notifications."
            });
        }

        notification.isRead = true;
        await notification.save();

        res.status(200).json({
            success: true,
            notification
        });
    } catch (error) {
        next(error);
    }
};

// PATCH /api/notifications/read-all
exports.markAllAsRead = async (req, res, next) => {
    try {
        await Notification.updateMany(
            { recipient: req.user._id, isRead: false },
            { $set: { isRead: true } }
        );

        res.status(200).json({
            success: true,
            message: "All notifications marked as read"
        });
    } catch (error) {
        next(error);
    }
};
