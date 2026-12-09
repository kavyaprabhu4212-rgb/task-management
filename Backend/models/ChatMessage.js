const mongoose = require("mongoose");

const chatMessageSchema = new mongoose.Schema({
    sender: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    workspace: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Workspace",
        required: true,
        index: true
    },
    message: {
        type: String,
        required: [true, "Message cannot be empty"],
        trim: true,
        maxlength: [1000, "Message cannot exceed 1000 characters"]
    },
    messageType: {
        type: String,
        enum: ["text", "system"],
        default: "text"
    }
}, {
    timestamps: true
});

chatMessageSchema.index({ workspace: 1, createdAt: 1 });

const ChatMessage = mongoose.model("ChatMessage", chatMessageSchema);

module.exports = ChatMessage;
