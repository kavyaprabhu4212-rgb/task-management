const express = require("express");
const { rateLimit, ipKeyGenerator } = require("express-rate-limit");

const authMiddleware = require("../middleware/authMiddleware");
const { summarizeTask } = require("../controllers/aiController");

const router = express.Router();

const aiRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // maximum 5 requests per user every 15 minutes
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) =>
        req.user?._id ? String(req.user._id) : ipKeyGenerator(req.ip),
    handler: (req, res) => {
        res.status(429).json({
            success: false,
            message:
                "Too many AI summary requests. Maximum 5 requests per user every 15 minutes."
        });
    }
});

// Authenticate first so rate limiting is scoped per authenticated user
router.post("/summarize/:taskId", authMiddleware, aiRateLimiter, summarizeTask);

module.exports = router;
