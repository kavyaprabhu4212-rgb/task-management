const User = require("../models/User");
const Task = require("../models/Task");
const mongoose = require("mongoose");

// ALLOWED USER FIELDS (Admin management)
const allowedFields = ["name", "email", "password", "role"];

const isPlainObject = (value) =>
    Boolean(value) && typeof value === "object" && !Array.isArray(value);

// INPUT SANITIZATION
const sanitizeUserInput = (data) => {
    const sanitizedData = {};

    for (const field of allowedFields) {
        if (Object.prototype.hasOwnProperty.call(data, field)) {
            let value = data[field];

            if (typeof value === "string") {
                value = value.trim();
            }

            if ((field === "email" || field === "role") && typeof value === "string") {
                value = value.toLowerCase();
            }

            sanitizedData[field] = value;
        }
    }

    return sanitizedData;
};

// VALIDATION
const validateUser = (data) => {
    if (
        data.name !== undefined &&
        (typeof data.name !== "string" || data.name.length < 2)
    ) {
        return "Name must contain at least 2 characters";
    }

    if (
        data.email !== undefined &&
        (typeof data.email !== "string" ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email))
    ) {
        return "Enter a valid email address";
    }

    if (
        data.password !== undefined &&
        (typeof data.password !== "string" || data.password.length < 6)
    ) {
        return "Password must contain at least 6 characters";
    }

    if (
        data.role !== undefined &&
        !["admin", "member"].includes(data.role)
    ) {
        return "Role must be either 'admin' or 'member'";
    }

    return null;
};

// CREATE USER
exports.createUser = async (req, res, next) => {
    try {
        if (!isPlainObject(req.body)) {
            return res.status(400).json({
                message: "Request body must be a JSON object"
            });
        }

        const sanitizedData = sanitizeUserInput(req.body);

        if (
            !sanitizedData.name ||
            !sanitizedData.email ||
            !sanitizedData.password
        ) {
            return res.status(400).json({
                message: "Name, email and password are required"
            });
        }

        const validationError = validateUser(sanitizedData);

        if (validationError) {
            return res.status(400).json({
                message: validationError
            });
        }

        const existingUser = await User.findOne({
            email: sanitizedData.email
        });

        if (existingUser) {
            return res.status(409).json({
                message: "Email already registered"
            });
        }

        // Password is hashed automatically by the User model pre-save hook
        const user = await User.create({
            name: sanitizedData.name,
            email: sanitizedData.email,
            password: sanitizedData.password,
            role: sanitizedData.role || "member"
        });

        res.status(201).json({
            message: "User created successfully",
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

// READ ALL USERS
exports.getUsers = async (req, res, next) => {
    try {
        const users = await User.find()
            .select("-password")
            .sort({ createdAt: -1 });

        res.status(200).json(users);
    } catch (error) {
        next(error);
    }
};

// READ SINGLE USER
exports.getUserById = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "Invalid User ID"
            });
        }

        const user = await User.findById(id).select("-password");

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        res.status(200).json(user);
    } catch (error) {
        next(error);
    }
};

// UPDATE USER
exports.updateUser = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "Invalid User ID"
            });
        }

        if (!isPlainObject(req.body)) {
            return res.status(400).json({
                message: "Request body must be a JSON object"
            });
        }

        const sanitizedData = sanitizeUserInput(req.body);

        if (Object.keys(sanitizedData).length === 0) {
            return res.status(400).json({
                message: "No valid fields provided"
            });
        }

        const validationError = validateUser(sanitizedData);

        if (validationError) {
            return res.status(400).json({
                message: validationError
            });
        }

        const user = await User.findById(id);

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        if (sanitizedData.email && sanitizedData.email !== user.email) {
            const emailConflict = await User.findOne({
                email: sanitizedData.email,
                _id: { $ne: id }
            });

            if (emailConflict) {
                return res.status(409).json({
                    message: "Email already registered"
                });
            }
        }

        Object.assign(user, sanitizedData);
        await user.save();

        res.status(200).json({
            message: "User updated successfully",
            user
        });
    } catch (error) {
        next(error);
    }
};

// DELETE USER
exports.deleteUser = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "Invalid User ID"
            });
        }

        if (req.user && String(req.user._id) === String(id)) {
            return res.status(400).json({
                message: "You cannot delete your own logged-in admin account"
            });
        }

        const user = await User.findByIdAndDelete(id);

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        await Task.deleteMany({ user: id });

        res.status(200).json({
            message: "User deleted successfully"
        });
    } catch (error) {
        next(error);
    }
};