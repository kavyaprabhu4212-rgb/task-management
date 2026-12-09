const mongoose = require("mongoose");
const Workspace = require("../models/Workspace");
const User = require("../models/User");
const { logAudit } = require("../config/logger");
const { recordActivity } = require("./activityController");

const isPlainObject = (value) =>
    Boolean(value) && typeof value === "object" && !Array.isArray(value);

const canAccessWorkspace = (workspace, user) => {
    if (!workspace || !user) return false;
    if (user.role === "admin") return true;
    if (String(workspace.owner?._id || workspace.owner) === String(user._id)) {
        return true;
    }
    return workspace.members.some(
        (m) => String(m?._id || m) === String(user._id)
    );
};

// Ensure a shared default Team Workspace exists and includes the user
const ensureDefaultWorkspaceForUser = async (userId) => {
    let defaultWorkspace = await Workspace.findOne({ isDefault: true });

    if (!defaultWorkspace) {
        defaultWorkspace = await Workspace.create({
            name: "Team Workspace",
            description: "Shared collaboration space for workspace members",
            owner: userId,
            members: [userId],
            isDefault: true
        });
        return defaultWorkspace;
    }

    const alreadyMember = defaultWorkspace.members.some(
        (m) => String(m) === String(userId)
    );
    if (!alreadyMember) {
        defaultWorkspace.members.push(userId);
        await defaultWorkspace.save();
    }

    return defaultWorkspace;
};

exports.canAccessWorkspace = canAccessWorkspace;
exports.ensureDefaultWorkspaceForUser = ensureDefaultWorkspaceForUser;

// GET /api/workspaces
exports.getWorkspaces = async (req, res, next) => {
    try {
        await ensureDefaultWorkspaceForUser(req.user._id);

        const filter =
            req.user.role === "admin"
                ? {}
                : { $or: [{ owner: req.user._id }, { members: req.user._id }] };

        const workspaces = await Workspace.find(filter)
            .populate("owner", "name email role")
            .populate("members", "name email role")
            .sort({ isDefault: -1, createdAt: 1 });

        res.status(200).json({
            success: true,
            workspaces
        });
    } catch (error) {
        next(error);
    }
};

// GET /api/workspaces/:id
exports.getWorkspaceById = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid Workspace ID"
            });
        }

        const workspace = await Workspace.findById(id)
            .populate("owner", "name email role")
            .populate("members", "name email role");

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
                workspaceId: id,
                message: "Unauthorized workspace access attempt"
            });
            return res.status(403).json({
                success: false,
                message: "Access denied to this workspace"
            });
        }

        res.status(200).json({
            success: true,
            workspace
        });
    } catch (error) {
        next(error);
    }
};

// POST /api/workspaces
exports.createWorkspace = async (req, res, next) => {
    try {
        if (!isPlainObject(req.body)) {
            return res.status(400).json({
                success: false,
                message: "Request body must be a JSON object"
            });
        }

        const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
        const description =
            typeof req.body.description === "string"
                ? req.body.description.trim()
                : "";

        if (name.length < 2) {
            return res.status(400).json({
                success: false,
                message: "Workspace name must contain at least 2 characters"
            });
        }

        const workspace = await Workspace.create({
            name,
            description,
            owner: req.user._id,
            members: [req.user._id],
            isDefault: false
        });

        await workspace.populate("owner", "name email role");
        await workspace.populate("members", "name email role");

        logAudit({
            event: "WORKSPACE_CREATED",
            userId: req.user._id,
            workspaceId: workspace._id,
            entityId: workspace._id,
            message: `User created workspace '${workspace.name}'`
        });

        await recordActivity({
            io: req.app.get("io"),
            userId: req.user._id,
            workspaceId: workspace._id,
            action: "WORKSPACE_JOINED",
            entityType: "Workspace",
            entityId: workspace._id,
            description: `Created and joined workspace "${workspace.name}"`,
            metadata: { workspaceName: workspace.name }
        });

        res.status(201).json({
            success: true,
            message: "Workspace created successfully",
            workspace
        });
    } catch (error) {
        next(error);
    }
};

// POST /api/workspaces/:id/members (Add member by email - owner or admin only)
exports.addWorkspaceMember = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid Workspace ID"
            });
        }

        if (!isPlainObject(req.body) || typeof req.body.email !== "string") {
            return res.status(400).json({
                success: false,
                message: "Member email is required"
            });
        }

        const workspace = await Workspace.findById(id);
        if (!workspace) {
            return res.status(404).json({
                success: false,
                message: "Workspace not found"
            });
        }

        const canManage =
            req.user.role === "admin" ||
            String(workspace.owner) === String(req.user._id);

        if (!canManage) {
            logAudit({
                level: "warn",
                event: "PERMISSION_DENIED",
                userId: req.user._id,
                workspaceId: id,
                message: "Non-owner member attempted to invite a workspace member"
            });
            return res.status(403).json({
                success: false,
                message: "Only the workspace owner or an admin can add members"
            });
        }

        const targetEmail = req.body.email.trim().toLowerCase();
        const userToAdd = await User.findOne({ email: targetEmail });
        if (!userToAdd) {
            return res.status(404).json({
                success: false,
                message: "No user found with that email"
            });
        }

        const alreadyMember = workspace.members.some(
            (m) => String(m) === String(userToAdd._id)
        );
        if (!alreadyMember) {
            workspace.members.push(userToAdd._id);
            await workspace.save();

            logAudit({
                event: "WORKSPACE_JOINED",
                userId: userToAdd._id,
                workspaceId: workspace._id,
                entityId: workspace._id,
                message: `User joined workspace '${workspace.name}'`,
                metadata: { addedBy: String(req.user._id) }
            });

            await recordActivity({
                io: req.app.get("io"),
                userId: userToAdd._id,
                workspaceId: workspace._id,
                action: "WORKSPACE_JOINED",
                entityType: "Workspace",
                entityId: workspace._id,
                description: `Joined workspace "${workspace.name}"`,
                metadata: { workspaceName: workspace.name }
            });
        }

        await workspace.populate("owner", "name email role");
        await workspace.populate("members", "name email role");

        res.status(200).json({
            success: true,
            message: "Member added to workspace",
            workspace
        });
    } catch (error) {
        next(error);
    }
};
