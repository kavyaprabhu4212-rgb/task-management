const mongoose = require("mongoose");

const activitySchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    workspace: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Workspace",
        default: null,
        index: true
    },
    action: {
        type: String,
        required: true,
        enum: [
            "TASK_CREATED",
            "TASK_UPDATED",
            "TASK_DELETED",
            "TASK_STATUS_CHANGED",
            "TASK_PRIORITY_CHANGED",
            "TASK_ATTACHMENT_UPLOADED",
            "USER_REGISTERED",
            "USER_LOGIN",
            "WORKSPACE_CREATED",
            "WORKSPACE_JOINED",
            "CHAT_MESSAGE_SENT"
        ]
    },
    entityType: {
        type: String,
        enum: ["Task", "User", "Workspace", "ChatMessage"],
        required: true
    },
    entityId: {
        type: mongoose.Schema.Types.ObjectId,
        default: null
    },
    description: {
        type: String,
        required: true,
        trim: true
    },
    metadata: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
    }
}, {
    timestamps: { createdAt: true, updatedAt: false }
});

activitySchema.index({ createdAt: -1 });

const Activity = mongoose.model("Activity", activitySchema);

module.exports = Activity;
