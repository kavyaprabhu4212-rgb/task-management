const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema({
    recipient: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },
    sender: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    type: {
        type: String,
        required: true,
        enum: [
            "TASK_ASSIGNED",
            "TASK_UPDATED",
            "TASK_STATUS_CHANGED",
            "CHAT_MESSAGE",
            "MENTION",
            "WORKSPACE_ACTIVITY"
        ]
    },
    message: {
        type: String,
        required: true,
        trim: true
    },
    relatedTask: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Task",
        default: null
    },
    workspace: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Workspace",
        default: null
    },
    isRead: {
        type: Boolean,
        default: false
    }
}, {
    timestamps: { createdAt: true, updatedAt: false }
});

notificationSchema.index({ recipient: 1, createdAt: -1 });

const Notification = mongoose.model("Notification", notificationSchema);

module.exports = Notification;
