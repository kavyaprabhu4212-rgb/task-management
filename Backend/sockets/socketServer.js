const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const User = require("../models/User");
const Workspace = require("../models/Workspace");
const ChatMessage = require("../models/ChatMessage");
const { canAccessWorkspace } = require("../controllers/workspaceController");
const { recordActivity } = require("../controllers/activityController");
const { createAndEmitNotification } = require("../controllers/notificationController");
const { logger, logAudit } = require("../config/logger");

let ioInstance = null;

// Per-user chat message rate limiter (max 10 messages per 15 seconds)
const CHAT_RATE_WINDOW_MS = 15 * 1000;
const CHAT_RATE_MAX = 10;
const userMessageTimestamps = new Map();

const isChatRateLimited = (userId) => {
    const key = String(userId);
    const now = Date.now();
    const history = (userMessageTimestamps.get(key) || []).filter(
        (ts) => now - ts < CHAT_RATE_WINDOW_MS
    );

    if (history.length >= CHAT_RATE_MAX) {
        userMessageTimestamps.set(key, history);
        return true;
    }

    history.push(now);
    userMessageTimestamps.set(key, history);
    return false;
};

const parseCookies = (cookieHeader) => {
    const cookies = {};
    if (!cookieHeader || typeof cookieHeader !== "string") {
        return cookies;
    }

    for (const part of cookieHeader.split(";")) {
        const idx = part.indexOf("=");
        if (idx === -1) continue;
        const name = part.slice(0, idx).trim();
        const rawVal = part.slice(idx + 1).trim();
        try {
            cookies[name] = decodeURIComponent(rawVal);
        } catch {
            cookies[name] = rawVal;
        }
    }

    return cookies;
};

const initSocketServer = (httpServer, allowedOrigins) => {
    const io = new Server(httpServer, {
        cors: {
            origin: (origin, callback) => {
                if (!origin || allowedOrigins.includes(origin)) {
                    return callback(null, true);
                }
                return callback(new Error("Not allowed by CORS"));
            },
            credentials: true
        }
    });

    // Authenticate every socket connection via the HttpOnly JWT cookie
    io.use(async (socket, next) => {
        try {
            const cookies = parseCookies(socket.handshake.headers?.cookie);
            const token = cookies.token;

            if (!token) {
                logAudit({
                    level: "warn",
                    event: "UNAUTHORIZED_ACCESS",
                    message: "Rejected unauthenticated Socket.io connection (missing token)"
                });
                return next(new Error("Authentication required"));
            }

            if (!process.env.JWT_SECRET) {
                return next(new Error("Server authentication is misconfigured"));
            }

            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            const user = await User.findById(decoded.id).select("-password");

            if (!user) {
                logAudit({
                    level: "warn",
                    event: "UNAUTHORIZED_ACCESS",
                    message: "Rejected Socket.io connection for non-existent user"
                });
                return next(new Error("User not found"));
            }

            // Never expose JWT or sensitive fields on socket
            socket.user = {
                _id: user._id,
                name: user.name,
                email: user.email,
                role: user.role
            };
            socket.joinedWorkspaces = new Set();

            next();
        } catch (error) {
            logAudit({
                level: "warn",
                event: "UNAUTHORIZED_ACCESS",
                message: "Rejected Socket.io connection due to invalid JWT",
                metadata: { reason: error.message }
            });
            next(new Error("Invalid or expired authentication token"));
        }
    });

    io.on("connection", (socket) => {
        const userRoom = `user:${socket.user._id}`;
        socket.join(userRoom);
        logger.info(`Socket connected: user ${socket.user._id}`);

        socket.on("workspace:join", async (payload = {}, ack) => {
            try {
                const { workspaceId } = payload || {};

                if (!workspaceId || !mongoose.Types.ObjectId.isValid(workspaceId)) {
                    const msg = "Invalid Workspace ID";
                    socket.emit("chat:error", { message: msg });
                    if (typeof ack === "function") ack({ success: false, message: msg });
                    return;
                }

                const workspace = await Workspace.findById(workspaceId);
                if (!workspace) {
                    const msg = "Workspace not found";
                    socket.emit("chat:error", { message: msg });
                    if (typeof ack === "function") ack({ success: false, message: msg });
                    return;
                }

                if (!canAccessWorkspace(workspace, socket.user)) {
                    logAudit({
                        level: "warn",
                        event: "PERMISSION_DENIED",
                        userId: socket.user._id,
                        workspaceId,
                        message: "Rejected unauthorized workspace:join socket attempt"
                    });
                    const msg = "Access denied to this workspace";
                    socket.emit("chat:error", { message: msg });
                    if (typeof ack === "function") ack({ success: false, message: msg });
                    return;
                }

                const room = `workspace:${workspaceId}`;
                socket.join(room);

                if (!socket.joinedWorkspaces.has(String(workspaceId))) {
                    socket.joinedWorkspaces.add(String(workspaceId));

                    logAudit({
                        event: "WORKSPACE_JOINED",
                        userId: socket.user._id,
                        workspaceId,
                        entityId: workspace._id,
                        message: `User joined workspace room '${workspace.name}'`
                    });

                    await recordActivity({
                        io,
                        userId: socket.user._id,
                        workspaceId: workspace._id,
                        action: "WORKSPACE_JOINED",
                        entityType: "Workspace",
                        entityId: workspace._id,
                        description: `Joined workspace "${workspace.name}"`,
                        metadata: { workspaceName: workspace.name }
                    });
                }

                if (typeof ack === "function") {
                    ack({ success: true, workspaceId: String(workspace._id) });
                }
            } catch (error) {
                logger.error("workspace:join error", { error: error.message });
                socket.emit("chat:error", { message: "Failed to join workspace" });
                if (typeof ack === "function") {
                    ack({ success: false, message: "Failed to join workspace" });
                }
            }
        });

        socket.on("workspace:leave", (payload = {}) => {
            const { workspaceId } = payload || {};
            if (workspaceId && mongoose.Types.ObjectId.isValid(workspaceId)) {
                socket.leave(`workspace:${workspaceId}`);
                socket.joinedWorkspaces.delete(String(workspaceId));
            }
        });

        socket.on("chat:typing", (payload = {}) => {
            const { workspaceId } = payload || {};
            if (!workspaceId || !socket.rooms.has(`workspace:${workspaceId}`)) {
                return;
            }
            socket.to(`workspace:${workspaceId}`).emit("chat:typing", {
                workspaceId,
                user: {
                    _id: socket.user._id,
                    name: socket.user.name
                }
            });
        });

        socket.on("chat:stop-typing", (payload = {}) => {
            const { workspaceId } = payload || {};
            if (!workspaceId || !socket.rooms.has(`workspace:${workspaceId}`)) {
                return;
            }
            socket.to(`workspace:${workspaceId}`).emit("chat:stop-typing", {
                workspaceId,
                user: {
                    _id: socket.user._id,
                    name: socket.user.name
                }
            });
        });

        socket.on("chat:send", async (payload = {}, ack) => {
            try {
                const { workspaceId, message } = payload || {};

                if (!workspaceId || !mongoose.Types.ObjectId.isValid(workspaceId)) {
                    const msg = "Valid Workspace ID is required";
                    socket.emit("chat:error", { message: msg });
                    if (typeof ack === "function") ack({ success: false, message: msg });
                    return;
                }

                if (isChatRateLimited(socket.user._id)) {
                    const msg = "Message rate limit exceeded. Please wait a few seconds.";
                    socket.emit("chat:error", { message: msg });
                    if (typeof ack === "function") ack({ success: false, message: msg });
                    return;
                }

                if (typeof message !== "string" || message.trim().length === 0) {
                    const msg = "Message cannot be empty";
                    socket.emit("chat:error", { message: msg });
                    if (typeof ack === "function") ack({ success: false, message: msg });
                    return;
                }

                const trimmedMessage = message.trim();
                if (trimmedMessage.length > 1000) {
                    const msg = "Message cannot exceed 1000 characters";
                    socket.emit("chat:error", { message: msg });
                    if (typeof ack === "function") ack({ success: false, message: msg });
                    return;
                }

                const workspace = await Workspace.findById(workspaceId).populate(
                    "members",
                    "name email"
                );
                if (!workspace) {
                    const msg = "Workspace not found";
                    socket.emit("chat:error", { message: msg });
                    if (typeof ack === "function") ack({ success: false, message: msg });
                    return;
                }

                if (!canAccessWorkspace(workspace, socket.user)) {
                    logAudit({
                        level: "warn",
                        event: "PERMISSION_DENIED",
                        userId: socket.user._id,
                        workspaceId,
                        message: "Unauthorized chat:send attempt rejected"
                    });
                    const msg = "Access denied. You are not a member of this workspace.";
                    socket.emit("chat:error", { message: msg });
                    if (typeof ack === "function") ack({ success: false, message: msg });
                    return;
                }

                const room = `workspace:${workspaceId}`;
                if (!socket.rooms.has(room)) {
                    socket.join(room);
                }

                // Always derive sender strictly from authenticated socket.user
                const chatDoc = await ChatMessage.create({
                    sender: socket.user._id,
                    workspace: workspace._id,
                    message: trimmedMessage,
                    messageType: "text"
                });

                await chatDoc.populate("sender", "name email role");

                io.to(room).emit("chat:message", chatDoc);

                logAudit({
                    event: "CHAT_MESSAGE_SENT",
                    userId: socket.user._id,
                    workspaceId: workspace._id,
                    entityId: chatDoc._id,
                    message: "User sent a workspace chat message"
                });

                await recordActivity({
                    io,
                    userId: socket.user._id,
                    workspaceId: workspace._id,
                    action: "CHAT_MESSAGE_SENT",
                    entityType: "ChatMessage",
                    entityId: chatDoc._id,
                    description: `Sent a chat message in "${workspace.name}"`,
                    metadata: {
                        workspaceName: workspace.name,
                        preview: trimmedMessage.slice(0, 80)
                    }
                });

                // Notify other workspace members (detecting @mentions)
                const lowerMsg = trimmedMessage.toLowerCase();
                const uniqueMemberIds = new Set(
                    [workspace.owner, ...workspace.members].map((m) =>
                        String(m?._id || m)
                    )
                );

                for (const memberId of uniqueMemberIds) {
                    if (memberId === String(socket.user._id)) continue;

                    const memberObj = workspace.members.find(
                        (m) => String(m?._id || m) === memberId
                    );
                    const memberName = memberObj?.name?.toLowerCase();
                    const isMentioned =
                        memberName && lowerMsg.includes(`@${memberName}`);

                    await createAndEmitNotification({
                        io,
                        recipientId: memberId,
                        senderId: socket.user._id,
                        type: isMentioned ? "MENTION" : "CHAT_MESSAGE",
                        message: isMentioned
                            ? `${socket.user.name} mentioned you in ${workspace.name}`
                            : `New message from ${socket.user.name} in ${workspace.name}`,
                        workspaceId: workspace._id
                    });
                }

                if (typeof ack === "function") {
                    ack({ success: true, message: chatDoc });
                }
            } catch (error) {
                logger.error("chat:send error", { error: error.message });
                socket.emit("chat:error", { message: "Failed to send message" });
                if (typeof ack === "function") {
                    ack({ success: false, message: "Failed to send message" });
                }
            }
        });

        socket.on("disconnect", (reason) => {
            logger.info(`Socket disconnected: user ${socket.user._id} (${reason})`);
        });
    });

    ioInstance = io;
    return io;
};

const getIO = () => ioInstance;

module.exports = {
    initSocketServer,
    getIO
};
