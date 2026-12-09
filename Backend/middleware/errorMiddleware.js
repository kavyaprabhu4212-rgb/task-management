// GLOBAL ERROR HANDLER
const multer = require("multer");
const { logger } = require("../config/logger");

const errorMiddleware = (err, req, res, next) => {
    logger.error(err.message, {
        statusCode: err.statusCode || 500,
        method: req.method,
        path: req.originalUrl
    });

    // Multer file size error
    if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
            return res.status(413).json({
                success: false,
                message: "Image size must not exceed 5 MB"
            });
        }

        return res.status(400).json({
            success: false,
            message: err.message
        });
    }

    // Unsupported image format
    if (err.message === "Only JPG, JPEG, PNG and WEBP images are allowed!") {
        return res.status(400).json({
            success: false,
            message: err.message
        });
    }
   
   
   
   
   
   
    // Malformed JSON request body
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({
            success: false,
            message: "Invalid JSON payload"
        });
    }

    // Duplicate MongoDB field error
    if (err.code === 11000) {
        return res.status(409).json({
            success: false,
            message: "This record already exists"
        });
    }

    // Mongoose validation error
    if (err.name === "ValidationError") {
        const errors = Object.values(err.errors).map(
            (error) => error.message
        );

        return res.status(400).json({
            success: false,
            message: "Validation failed",
            errors
        });
    }

    // Invalid MongoDB ObjectId
    if (err.name === "CastError") {
        return res.status(400).json({
            success: false,
            message: "Invalid ID format"
        });
    }

    // MongoDB operator or malformed request errors
    if (err.name === "StrictModeError") {
        return res.status(400).json({
            success: false,
            message: "Invalid input fields"
        });
    }

    // Default server error
    res.status(err.statusCode || 500).json({
        success: false,
        message: err.statusCode
            ? err.message
            : "Internal Server Error"
    });
};

module.exports = errorMiddleware;