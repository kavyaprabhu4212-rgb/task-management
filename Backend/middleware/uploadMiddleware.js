const path = require("path");
const multer = require("multer");

// Store uploaded images temporarily in memory
const storage = multer.memoryStorage();

// Allow only specific image formats
const fileFilter = (req, file, cb) => {
    const allowedMimeTypes = [
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp"
    ];
    const allowedExtensions = [".jpg", ".jpeg", ".png", ".webp"];
    const ext = path.extname(file.originalname || "").toLowerCase();

    const validMime = allowedMimeTypes.includes(file.mimetype);
    const validExt = !ext || allowedExtensions.includes(ext);

    if (validMime && validExt) {
        cb(null, true);
    } else {
        cb(new Error("Only JPG, JPEG, PNG and WEBP images are allowed!"), false);
    }
};

// Configure Multer
const upload = multer({
    storage: storage,

    limits: {
        fileSize: 5 * 1024 * 1024 // 5 MB
    },

    fileFilter: fileFilter
});

module.exports = upload;