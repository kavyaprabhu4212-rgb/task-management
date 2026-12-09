const { logAudit } = require("../config/logger");

const roleMiddleware = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user) {
            logAudit({
                level: "warn",
                event: "UNAUTHORIZED_ACCESS",
                message: "Unauthenticated access attempt to protected role route"
            });
            return res.status(401).json({
                success: false,
                message: "Authentication required"
            });
        }

        if (!allowedRoles.includes(req.user.role)) {
            logAudit({
                level: "warn",
                event: "PERMISSION_DENIED",
                userId: req.user._id,
                message: `Role '${req.user.role}' denied access to route requiring ${allowedRoles.join(", ")}`
            });
            return res.status(403).json({
                success: false,
                message: "Access denied. Insufficient permissions."
            });
        }

        next();
    };
};

module.exports = roleMiddleware;
