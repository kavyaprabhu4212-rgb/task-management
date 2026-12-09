const mongoose = require("mongoose");
const Task = require("../models/Task");
const User = require("../models/User");
const cloudinary = require("../config/cloudinary");
const { logAudit } = require("../config/logger");
const { recordActivity } = require("./activityController");
const { createAndEmitNotification } = require("./notificationController");
const { ensureDefaultWorkspaceForUser } = require("./workspaceController");

const allowedFields = [
    "title",
    "description",
    "status",
    "priority",
    "dueDate"
];

const isPlainObject = (value) =>
    Boolean(value) && typeof value === "object" && !Array.isArray(value);

const sanitizeTaskInput = (data) => {
    const sanitized = {};

    allowedFields.forEach((field) => {
        if (Object.prototype.hasOwnProperty.call(data, field)) {
            let value = data[field];

            if (typeof value === "string") {
                value = value.trim();
            }

            if (field === "dueDate" && value === "") {
                value = null;
            }

            sanitized[field] = value;
        }
    });

    return sanitized;
};

const validateTaskFields = (data) => {
    if (
        data.title !== undefined &&
        (typeof data.title !== "string" || data.title.length === 0)
    ) {
        return "Task title cannot be empty";
    }

    if (
        data.description !== undefined &&
        typeof data.description !== "string"
    ) {
        return "Description must be a string";
    }

    if (
        data.status !== undefined &&
        !["Pending", "In Progress", "Completed"].includes(data.status)
    ) {
        return "Invalid task status";
    }

    if (
        data.priority !== undefined &&
        !["Low", "Medium", "High"].includes(data.priority)
    ) {
        return "Invalid task priority";
    }

    if (data.dueDate !== undefined && data.dueDate !== null) {
        if (
            typeof data.dueDate !== "string" ||
            isNaN(Date.parse(data.dueDate))
        ) {
            return "Invalid due date";
        }
    }

    return null;
};

const canAccessTask = (task, user) => {
    if (!user) return false;
    if (user.role === "admin") return true;
    const ownerId = task.user?._id || task.user;
    return String(ownerId) === String(user._id);
};

// ==========================================
// 1. CREATE TASK
// ==========================================
exports.createTask = async (req, res, next) => {
    try {
        if (!isPlainObject(req.body)) {
            return res.status(400).json({
                success: false,
                message: "Request body must be a JSON object"
            });
        }

        const sanitizedData = sanitizeTaskInput(req.body);

        if (!sanitizedData.title) {
            return res.status(400).json({
                success: false,
                message: "Task title is required"
            });
        }

        const validationError = validateTaskFields(sanitizedData);

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError
            });
        }

        // Members always create tasks owned by themselves; admins can assign a user
        let taskOwnerId = req.user._id;
        if (req.user.role === "admin" && req.body.user) {
            if (!mongoose.Types.ObjectId.isValid(req.body.user)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid User ID"
                });
            }

            const existingUser = await User.findById(req.body.user);
            if (!existingUser) {
                return res.status(404).json({
                    success: false,
                    message: "User not found"
                });
            }
            taskOwnerId = existingUser._id;
        }

        const task = await Task.create({
            ...sanitizedData,
            user: taskOwnerId
        });

        await task.populate("user", "name email");

        const io = req.app.get("io");
        const workspace = await ensureDefaultWorkspaceForUser(req.user._id);

        logAudit({
            event: "TASK_CREATED",
            userId: req.user._id,
            entityId: task._id,
            workspaceId: workspace?._id,
            message: `User created task '${task.title}'`
        });

        await recordActivity({
            io,
            userId: req.user._id,
            workspaceId: workspace?._id || null,
            action: "TASK_CREATED",
            entityType: "Task",
            entityId: task._id,
            description: `Created task "${task.title}"`,
            metadata: {
                taskTitle: task.title,
                status: task.status,
                priority: task.priority
            }
        });

        if (String(taskOwnerId) !== String(req.user._id)) {
            logAudit({
                event: "TASK_ASSIGNED",
                userId: req.user._id,
                entityId: task._id,
                workspaceId: workspace?._id,
                message: "Admin assigned a task to another user",
                metadata: { assignedTo: String(taskOwnerId) }
            });

            await createAndEmitNotification({
                io,
                recipientId: taskOwnerId,
                senderId: req.user._id,
                type: "TASK_ASSIGNED",
                message: `${req.user.name} assigned you the task "${task.title}"`,
                relatedTask: task._id,
                workspaceId: workspace?._id || null
            });
        }

        res.status(201).json({
            success: true,
            message: "Task created successfully",
            task
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// 2. GET ALL TASKS
// ==========================================
exports.getTasks = async (req, res, next) => {
    try {
        const filter = req.user.role === "admin" ? {} : { user: req.user._id };

        const tasks = await Task.find(filter)
            .populate("user", "name email")
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: tasks.length,
            tasks
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// 3. GET TASK BY ID
// ==========================================
exports.getTaskById = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid Task ID"
            });
        }

        const task = await Task.findById(id)
            .populate("user", "name email");

        if (!task) {
            return res.status(404).json({
                success: false,
                message: "Task not found"
            });
        }

        if (!canAccessTask(task, req.user)) {
            logAudit({
                level: "warn",
                event: "PERMISSION_DENIED",
                userId: req.user._id,
                entityId: id,
                message: "Unauthorized attempt to view another user's task"
            });
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only view your own tasks."
            });
        }

        res.status(200).json({
            success: true,
            task
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// 4. UPDATE TASK
// ==========================================
exports.updateTask = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid Task ID"
            });
        }

        if (!isPlainObject(req.body)) {
            return res.status(400).json({
                success: false,
                message: "Request body must be a JSON object"
            });
        }

        const existingTask = await Task.findById(id);

        if (!existingTask) {
            return res.status(404).json({
                success: false,
                message: "Task not found"
            });
        }

        if (!canAccessTask(existingTask, req.user)) {
            logAudit({
                level: "warn",
                event: "PERMISSION_DENIED",
                userId: req.user._id,
                entityId: id,
                message: "Unauthorized attempt to update another user's task"
            });
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only update your own tasks."
            });
        }

        const updateData = sanitizeTaskInput(req.body);

        if (
            req.user.role === "admin" &&
            Object.prototype.hasOwnProperty.call(req.body, "user")
        ) {
            if (!mongoose.Types.ObjectId.isValid(req.body.user)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid User ID"
                });
            }
            const targetUser = await User.findById(req.body.user);
            if (!targetUser) {
                return res.status(404).json({
                    success: false,
                    message: "User not found"
                });
            }
            updateData.user = targetUser._id;
        }

        if (Object.keys(updateData).length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid fields provided for update"
            });
        }

        const validationError = validateTaskFields(updateData);

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError
            });
        }

        const task = await Task.findByIdAndUpdate(
            id,
            { $set: updateData },
            {
                new: true,
                runValidators: true
            }
        ).populate("user", "name email");

        const io = req.app.get("io");
        const workspace = await ensureDefaultWorkspaceForUser(req.user._id);
        const ownerId = task.user?._id || task.user;

        logAudit({
            event: "TASK_UPDATED",
            userId: req.user._id,
            entityId: task._id,
            workspaceId: workspace?._id,
            message: `User updated task '${task.title}'`
        });

        const statusChanged =
            updateData.status !== undefined &&
            updateData.status !== existingTask.status;
        const priorityChanged =
            updateData.priority !== undefined &&
            updateData.priority !== existingTask.priority;

        if (statusChanged) {
            await recordActivity({
                io,
                userId: req.user._id,
                workspaceId: workspace?._id || null,
                action: "TASK_STATUS_CHANGED",
                entityType: "Task",
                entityId: task._id,
                description: `Changed status of "${task.title}" from ${existingTask.status} to ${task.status}`,
                metadata: {
                    taskTitle: task.title,
                    from: existingTask.status,
                    to: task.status
                }
            });
        }

        if (priorityChanged) {
            await recordActivity({
                io,
                userId: req.user._id,
                workspaceId: workspace?._id || null,
                action: "TASK_PRIORITY_CHANGED",
                entityType: "Task",
                entityId: task._id,
                description: `Changed priority of "${task.title}" from ${existingTask.priority} to ${task.priority}`,
                metadata: {
                    taskTitle: task.title,
                    from: existingTask.priority,
                    to: task.priority
                }
            });
        }

        await recordActivity({
            io,
            userId: req.user._id,
            workspaceId: workspace?._id || null,
            action: "TASK_UPDATED",
            entityType: "Task",
            entityId: task._id,
            description: `Updated task "${task.title}"`,
            metadata: { taskTitle: task.title }
        });

        if (String(ownerId) !== String(req.user._id)) {
            await createAndEmitNotification({
                io,
                recipientId: ownerId,
                senderId: req.user._id,
                type: statusChanged ? "TASK_STATUS_CHANGED" : "TASK_UPDATED",
                message: statusChanged
                    ? `${req.user.name} changed status of "${task.title}" to ${task.status}`
                    : `${req.user.name} updated your task "${task.title}"`,
                relatedTask: task._id,
                workspaceId: workspace?._id || null
            });
        }

        if (
            updateData.user &&
            String(updateData.user) !== String(existingTask.user) &&
            String(updateData.user) !== String(req.user._id)
        ) {
            logAudit({
                event: "TASK_ASSIGNED",
                userId: req.user._id,
                entityId: task._id,
                workspaceId: workspace?._id,
                message: "Admin reassigned task to another user",
                metadata: { assignedTo: String(updateData.user) }
            });
            await createAndEmitNotification({
                io,
                recipientId: updateData.user,
                senderId: req.user._id,
                type: "TASK_ASSIGNED",
                message: `${req.user.name} assigned you the task "${task.title}"`,
                relatedTask: task._id,
                workspaceId: workspace?._id || null
            });
        }

        res.status(200).json({
            success: true,
            message: "Task updated successfully",
            task
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// 5. DELETE TASK
// ==========================================
exports.deleteTask = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid Task ID"
            });
        }

        const task = await Task.findById(id);

        if (!task) {
            return res.status(404).json({
                success: false,
                message: "Task not found"
            });
        }

        if (!canAccessTask(task, req.user)) {
            logAudit({
                level: "warn",
                event: "PERMISSION_DENIED",
                userId: req.user._id,
                entityId: id,
                message: "Unauthorized attempt to delete another user's task"
            });
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only delete your own tasks."
            });
        }

        await Task.findByIdAndDelete(id);

        const io = req.app.get("io");
        const workspace = await ensureDefaultWorkspaceForUser(req.user._id);

        logAudit({
            event: "TASK_DELETED",
            userId: req.user._id,
            entityId: task._id,
            workspaceId: workspace?._id,
            message: `User deleted task '${task.title}'`
        });

        await recordActivity({
            io,
            userId: req.user._id,
            workspaceId: workspace?._id || null,
            action: "TASK_DELETED",
            entityType: "Task",
            entityId: task._id,
            description: `Deleted task "${task.title}"`,
            metadata: { taskTitle: task.title }
        });

        res.status(200).json({
            success: true,
            message: "Task deleted successfully"
        });

    } catch (error) {
        next(error);
    }
};


// ==========================================
// 6. UPLOAD TASK ATTACHMENT
// ==========================================
exports.uploadTaskAttachment = async (req, res, next) => {
    try {
        const { id } = req.params;

        // Validate Task ID
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid Task ID"
            });
        }

        // Check selected image
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Please select an image"
            });
        }

        if (
            !process.env.CLOUDINARY_CLOUD_NAME ||
            !process.env.CLOUDINARY_API_KEY ||
            !process.env.CLOUDINARY_API_SECRET
        ) {
            const configError = new Error("Cloudinary configuration is missing");
            configError.statusCode = 500;
            return next(configError);
        }

        // Find task
        const task = await Task.findById(id);

        if (!task) {
            return res.status(404).json({
                success: false,
                message: "Task not found"
            });
        }

        if (!canAccessTask(task, req.user)) {
            logAudit({
                level: "warn",
                event: "PERMISSION_DENIED",
                userId: req.user._id,
                entityId: id,
                message: "Unauthorized attempt to upload attachment to another user's task"
            });
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only upload attachments to your own tasks."
            });
        }

        // Upload image to Cloudinary
        let uploadResult;
        try {
            uploadResult = await new Promise((resolve, reject) => {
                const uploadStream = cloudinary.uploader.upload_stream(
                    {
                        folder: "task_attachments",
                        resource_type: "image"
                    },
                    (error, result) => {
                        if (error) {
                            reject(error);
                        } else {
                            resolve(result);
                        }
                    }
                );

                uploadStream.end(req.file.buffer);
            });
        } catch (cloudError) {
            const err = new Error(
                `Cloudinary upload failed: ${cloudError.message || "Unable to upload image"}`
            );
            err.statusCode =
                cloudError.http_code &&
                cloudError.http_code >= 400 &&
                cloudError.http_code < 600
                    ? cloudError.http_code
                    : 502;
            return next(err);
        }

        if (!uploadResult?.secure_url || !uploadResult?.public_id) {
            const err = new Error("Cloudinary upload did not return a valid image URL");
            err.statusCode = 502;
            return next(err);
        }

        // Save image URL and public ID
        task.attachment = {
            url: uploadResult.secure_url,
            publicId: uploadResult.public_id
        };

        await task.save();

        const io = req.app.get("io");
        const workspace = await ensureDefaultWorkspaceForUser(req.user._id);

        logAudit({
            event: "TASK_ATTACHMENT_UPLOADED",
            userId: req.user._id,
            entityId: task._id,
            workspaceId: workspace?._id,
            message: `User uploaded attachment for task '${task.title}'`
        });

        await recordActivity({
            io,
            userId: req.user._id,
            workspaceId: workspace?._id || null,
            action: "TASK_ATTACHMENT_UPLOADED",
            entityType: "Task",
            entityId: task._id,
            description: `Uploaded attachment to "${task.title}"`,
            metadata: { taskTitle: task.title }
        });

        res.status(200).json({
            success: true,
            message: "Task attachment uploaded successfully",
            attachment: task.attachment
        });

    } catch (error) {
        next(error);
    }
};