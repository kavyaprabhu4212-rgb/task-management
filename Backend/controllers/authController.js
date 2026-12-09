const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { logAudit } = require("../config/logger");
const { recordActivity } = require("./activityController");
const { ensureDefaultWorkspaceForUser } = require("./workspaceController");

const isPlainObject = (value) =>
    Boolean(value) && typeof value === "object" && !Array.isArray(value);

const getCookieOptions = () => {
    const isProduction = process.env.NODE_ENV === "production";
    return {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? "none" : "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    };
};

const signToken = (user) => {
    if (!process.env.JWT_SECRET) {
        const error = new Error("JWT_SECRET is not configured on the server");
        error.statusCode = 500;
        throw error;
    }

    return jwt.sign(
        { id: user._id, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: "7d" }
    );
};

// POST /api/auth/register
exports.register = async (req, res, next) => {
    try {
        if (!isPlainObject(req.body)) {
            return res.status(400).json({
                success: false,
                message: "Request body must be a JSON object"
            });
        }

        const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
        const email =
            typeof req.body.email === "string"
                ? req.body.email.trim().toLowerCase()
                : "";
        const password =
            typeof req.body.password === "string" ? req.body.password : "";

        if (!name || !email || !password) {
            return res.status(400).json({
                success: false,
                message: "Name, email and password are required"
            });
        }

        if (name.length < 2) {
            return res.status(400).json({
                success: false,
                message: "Name must contain at least 2 characters"
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid email address"
            });
        }

        if (password.length < 6) {
            return res.status(400).json({
                success: false,
                message: "Password must contain at least 6 characters"
            });
        }

        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "Email already registered"
            });
        }

        // Public registration ALWAYS assigns role "member" (ignores any role sent by client)
        const user = await User.create({
            name,
            email,
            password,
            role: "member"
        });

        const token = signToken(user);
        res.cookie("token", token, getCookieOptions());

        const defaultWorkspace = await ensureDefaultWorkspaceForUser(user._id);

        logAudit({
            event: "USER_REGISTERED",
            userId: user._id,
            entityId: user._id,
            workspaceId: defaultWorkspace?._id,
            message: "New user registered with default member role"
        });

        await recordActivity({
            io: req.app.get("io"),
            userId: user._id,
            workspaceId: defaultWorkspace?._id || null,
            action: "USER_REGISTERED",
            entityType: "User",
            entityId: user._id,
            description: "Registered a new account",
            metadata: { role: user.role }
        });

        res.status(201).json({
            success: true,
            message: "Registration successful",
            user: {
                _id: user._id,
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });
    } catch (error) {
        next(error);
    }
};

// POST /api/auth/login
exports.login = async (req, res, next) => {
    try {
        if (!isPlainObject(req.body)) {
            return res.status(400).json({
                success: false,
                message: "Request body must be a JSON object"
            });
        }

        const email =
            typeof req.body.email === "string"
                ? req.body.email.trim().toLowerCase()
                : "";
        const password =
            typeof req.body.password === "string" ? req.body.password : "";

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required"
            });
        }

        const user = await User.findOne({ email }).select("+password");

        if (!user) {
            logAudit({
                level: "warn",
                event: "UNAUTHORIZED_ACCESS",
                message: "Failed login attempt for unknown email"
            });
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        const isMatch = await user.comparePassword(password);

        if (!isMatch) {
            logAudit({
                level: "warn",
                event: "UNAUTHORIZED_ACCESS",
                userId: user._id,
                message: "Failed login attempt with incorrect password"
            });
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        const token = signToken(user);
        res.cookie("token", token, getCookieOptions());

        const defaultWorkspace = await ensureDefaultWorkspaceForUser(user._id);

        logAudit({
            event: "USER_LOGIN",
            userId: user._id,
            entityId: user._id,
            workspaceId: defaultWorkspace?._id,
            message: "User logged in successfully"
        });

        await recordActivity({
            io: req.app.get("io"),
            userId: user._id,
            workspaceId: defaultWorkspace?._id || null,
            action: "USER_LOGIN",
            entityType: "User",
            entityId: user._id,
            description: "Logged into the workspace"
        });

        res.status(200).json({
            success: true,
            message: "Login successful",
            user: {
                _id: user._id,
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });
    } catch (error) {
        next(error);
    }
};

// POST /api/auth/logout
exports.logout = (req, res) => {
    let userId = null;
    try {
        const token = req.cookies?.token;
        if (token && process.env.JWT_SECRET) {
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            userId = decoded.id;
        }
    } catch {
        // Ignore expired/invalid token on logout
    }

    const isProduction = process.env.NODE_ENV === "production";
    res.clearCookie("token", {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? "none" : "lax"
    });

    logAudit({
        event: "USER_LOGOUT",
        userId,
        message: "User logged out"
    });

    res.status(200).json({
        success: true,
        message: "Logged out successfully"
    });
};

// GET /api/auth/me
exports.getMe = (req, res) => {
    res.status(200).json({
        success: true,
        user: {
            _id: req.user._id,
            id: req.user._id,
            name: req.user.name,
            email: req.user.email,
            role: req.user.role
        }
    });
};
