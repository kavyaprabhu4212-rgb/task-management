module.exports = {
    testEnvironment: "node",
    roots: ["<rootDir>/tests"],
    testMatch: ["<rootDir>/tests/**/*.test.js"],
    setupFiles: ["<rootDir>/tests/jest.env.js"],
    testTimeout: 60000,
    clearMocks: true,
    restoreMocks: true,
    watchman: false,
    coverageDirectory: "coverage",
    collectCoverageFrom: [
        "controllers/authController.js",
        "controllers/taskController.js",
        "middleware/authMiddleware.js",
        "middleware/roleMiddleware.js",
        "routes/authRoutes.js",
        "routes/taskRoutes.js"
    ]
};
