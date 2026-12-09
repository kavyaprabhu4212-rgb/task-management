const mongoose = require("mongoose");

const workspaceSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, "Workspace name is required"],
        trim: true,
        minlength: [2, "Workspace name must be at least 2 characters"],
        maxlength: [80, "Workspace name cannot exceed 80 characters"]
    },
    description: {
        type: String,
        trim: true,
        default: ""
    },
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    members: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User"
        }
    ],
    isDefault: {
        type: Boolean,
        default: false
    }
}, {
    timestamps: true
});

const Workspace = mongoose.model("Workspace", workspaceSchema);

module.exports = Workspace;
