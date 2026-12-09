const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const mongoSanitize = require("express-mongo-sanitize");

const errorMiddleware = require("./middleware/errorMiddleware");
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const taskRoutes = require("./routes/taskRoutes");
const aiRoutes = require("./routes/aiRoutes");
const activityRoutes = require("./routes/activityRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const chatRoutes = require("./routes/chatRoutes");
const workspaceRoutes = require("./routes/workspaceRoutes");

const app = express();

// SECURITY MIDDLEWARE
app.use(helmet());

// CORS (credentials: true required for HttpOnly JWT cookies)
const allowedOrigins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173"
];
if (process.env.CLIENT_URL) {
    allowedOrigins.push(process.env.CLIENT_URL);
}

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        const error = new Error("Not allowed by CORS");
        error.statusCode = 403;
        return callback(error);
    },
    credentials: true
}));

// COOKIE & JSON PARSERS
app.use(cookieParser());
app.use(express.json());

// NOSQL INJECTION SANITIZATION (Express 5 safe: mutate in place without reassigning req.query getter)
app.use((req, res, next) => {
    if (req.body) mongoSanitize.sanitize(req.body);
    if (req.params) mongoSanitize.sanitize(req.params);
    if (req.query) mongoSanitize.sanitize(req.query);
    next();
});

// HOME ROUTE
app.get("/", (req, res) => {
    res.send("Task Management API is Running Successfully!");
});

// AUTH ROUTES
app.use("/api/auth", authRoutes);

// USER ROUTES (Admin protected)
app.use("/api/users", userRoutes);
app.use("/api/admin/users", userRoutes);

// TASK ROUTES (Authenticated; role & ownership checked in controller)
app.use("/api/tasks", taskRoutes);

// AI ROUTES (Authenticated + 5 req / 15 min rate limit)
app.use("/api/ai", aiRoutes);

// ACTIVITY, NOTIFICATION, CHAT & WORKSPACE ROUTES
app.use("/api/activities", activityRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/workspaces", workspaceRoutes);

// NOT FOUND ROUTE
app.use((req, res, next) => {
    const error = new Error("Route Not Found");
    error.statusCode = 404;
    next(error);
});

// GLOBAL ERROR HANDLER
app.use(errorMiddleware);

app.allowedOrigins = allowedOrigins;

module.exports = app;
