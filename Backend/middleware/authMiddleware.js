const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { logAudit } = require("../config/logger");

const authMiddleware = async (req, res, next) => {
    try {
        const token = req.cookies?.token;

        if (!token) {
            logAudit({
                level: "warn",
                event: "UNAUTHORIZED_ACCESS",
                message: `Unauthenticated HTTP request to ${req.method} ${req.originalUrl}`
            });
            return res.status(401).json({
                success: false,
                message: "Authentication required. Please log in."
            });
        }

        if (!process.env.JWT_SECRET) {
            const configError = new Error("JWT_SECRET is not configured on the server");
            configError.statusCode = 500;
            return next(configError);
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const user = await User.findById(decoded.id).select("-password");

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Authenticated user no longer exists"
            });
        }

        // Always attach the authoritative database user record (never trust frontend role)
        req.user = user;
        next();
    } catch (error) {
        if (
            error.name === "JsonWebTokenError" ||
            error.name === "TokenExpiredError"
        ) {
            return res.status(401).json({
                success: false,
                message: "Invalid or expired authentication token"
            });
        }
        next(error);
    }
};

module.exports = authMiddleware;
