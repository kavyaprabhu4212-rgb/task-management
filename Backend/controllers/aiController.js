const mongoose = require("mongoose");
const Task = require("../models/Task");
const { logAudit } = require("../config/logger");

const extractJsonText = (rawText) => {
    const trimmed = rawText.trim();
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    return fenceMatch ? fenceMatch[1].trim() : trimmed;
};

// POST /api/ai/summarize/:taskId
exports.summarizeTask = async (req, res, next) => {
    try {
        const { taskId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(taskId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid Task ID"
            });
        }

        const task = await Task.findById(taskId).populate("user", "name email");

        if (!task) {
            return res.status(404).json({
                success: false,
                message: "Task not found"
            });
        }

        // Verify ownership for members; admins can summarize any task
        const ownerId = task.user?._id || task.user;
        if (
            req.user.role !== "admin" &&
            String(ownerId) !== String(req.user._id)
        ) {
            logAudit({
                level: "warn",
                event: "PERMISSION_DENIED",
                userId: req.user._id,
                entityId: taskId,
                message: "Unauthorized attempt to summarize another user's task"
            });
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only summarize your own tasks."
            });
        }

        const apiKey = process.env.GEMINI_API_KEY?.trim();
        if (!apiKey) {
            return res.status(503).json({
                success: false,
                message: "AI summarizer is not configured (GEMINI_API_KEY missing on server)."
            });
        }

        const prompt = `Analyze this task and return strictly valid JSON with keys:
- "summary": concise 1-2 sentence overview string
- "keyPoints": array of 2-4 short bullet strings
- "actionItems": array of 2-4 concrete action item strings
- "nextSteps": array of 1-3 immediate next step strings
- "urgency": one of "Low", "Medium", "High", or "Critical" with brief justification

Task Details:
Title: ${task.title}
Description: ${task.description || "No description provided"}
Status: ${task.status}
Priority: ${task.priority}
Due Date: ${task.dueDate ? new Date(task.dueDate).toISOString().split("T")[0] : "Not set"}`;

        const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

        const geminiResponse = await fetch(endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey
            },
            body: JSON.stringify({
                contents: [
                    {
                        parts: [{ text: prompt }]
                    }
                ],
                generationConfig: {
                    temperature: 0.3,
                    responseMimeType: "application/json"
                }
            })
        });

        if (!geminiResponse.ok) {
            const errPayload = await geminiResponse.json().catch(() => ({}));
            const apiMsg =
                errPayload?.error?.message ||
                `Gemini API responded with status ${geminiResponse.status}`;

            const err = new Error(`AI summary generation failed: ${apiMsg}`);
            err.statusCode = geminiResponse.status >= 400 && geminiResponse.status < 500
                ? 502
                : 503;
            return next(err);
        }

        const result = await geminiResponse.json();
        const rawText =
            result?.candidates?.[0]?.content?.parts?.[0]?.text || "";

        if (!rawText) {
            const err = new Error("Gemini API returned an empty response");
            err.statusCode = 502;
            return next(err);
        }

        let parsed;
        try {
            parsed = JSON.parse(extractJsonText(rawText));
        } catch {
            const err = new Error("Failed to parse structured AI summary response");
            err.statusCode = 502;
            return next(err);
        }

        const toStringArray = (val) =>
            Array.isArray(val) ? val.map(String).filter(Boolean) : [];

        const data = {
            summary: typeof parsed.summary === "string" ? parsed.summary : "",
            keyPoints: toStringArray(parsed.keyPoints),
            actionItems: toStringArray(parsed.actionItems),
            nextSteps: toStringArray(parsed.nextSteps),
            urgency: typeof parsed.urgency === "string" ? parsed.urgency : task.priority
        };

        res.status(200).json({
            success: true,
            taskId: task._id,
            data
        });
    } catch (error) {
        next(error);
    }
};
