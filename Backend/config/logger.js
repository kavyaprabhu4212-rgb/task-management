const fs = require("fs");
const path = require("path");
const winston = require("winston");

const logsDir = path.resolve(__dirname, "..", "logs");
if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
}

const SENSITIVE_KEYS = new Set([
    "password",
    "token",
    "jwt",
    "cookie",
    "cookies",
    "authorization",
    "apikey",
    "api_key",
    "api_secret",
    "secret",
    "mongo_uri",
    "gemini_api_key",
    "cloudinary_api_secret",
    "jwt_secret"
]);

const sanitizeLogValue = (value, depth = 0) => {
    if (depth > 4 || value === null || value === undefined) {
        return value;
    }

    if (Array.isArray(value)) {
        return value.map((item) => sanitizeLogValue(item, depth + 1));
    }

    if (typeof value === "object" && !(value instanceof Date)) {
        const cleaned = {};
        for (const [key, val] of Object.entries(value)) {
            if (SENSITIVE_KEYS.has(key.toLowerCase())) {
                cleaned[key] = "[REDACTED]";
            } else {
                cleaned[key] = sanitizeLogValue(val, depth + 1);
            }
        }
        return cleaned;
    }

    return value;
};

const jsonFormat = winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
);

// Application & error logger (combined.log + error.log + console)
const logger = winston.createLogger({
    level: process.env.LOG_LEVEL || "info",
    format: jsonFormat,
    transports: [
        new winston.transports.File({
            filename: path.join(logsDir, "error.log"),
            level: "error"
        }),
        new winston.transports.File({
            filename: path.join(logsDir, "combined.log")
        }),
        new winston.transports.Console({
            format: winston.format.combine(
                winston.format.colorize(),
                winston.format.timestamp({ format: "HH:mm:ss" }),
                winston.format.printf(
                    ({ level, message, timestamp }) =>
                        `${timestamp} [${level}]: ${message}`
                )
            )
        })
    ]
});

// Dedicated security & domain audit logger (writes strictly to audit.log)
const auditLogger = winston.createLogger({
    level: "info",
    format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json()
    ),
    transports: [
        new winston.transports.File({
            filename: path.join(logsDir, "audit.log")
        })
    ]
});

const logAudit = ({
    level = "info",
    event,
    userId = null,
    entityId = null,
    workspaceId = null,
    message,
    metadata = {}
}) => {
    auditLogger.log({
        level,
        event,
        userId: userId ? String(userId) : null,
        entityId: entityId ? String(entityId) : null,
        workspaceId: workspaceId ? String(workspaceId) : null,
        message,
        metadata: sanitizeLogValue(metadata)
    });
};

module.exports = {
    logger,
    auditLogger,
    logAudit,
    sanitizeLogValue
};
