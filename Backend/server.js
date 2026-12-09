const path = require("path");
const http = require("http");
const dotenv = require("dotenv");

// Load environment variables BEFORE importing modules that read process.env (e.g. Cloudinary)
dotenv.config({ path: path.resolve(__dirname, ".env") });

const app = require("./app");
const connectDB = require("./config/db");
const { logger } = require("./config/logger");
const { initSocketServer } = require("./sockets/socketServer");

const server = http.createServer(app);
const PORT = process.env.PORT || 5000;

// ATTACH SOCKET.IO TO HTTP SERVER
const io = initSocketServer(server, app.allowedOrigins);
app.set("io", io);

// START SERVER
const startServer = async () => {
    try {
        await connectDB();

        server.listen(PORT, () => {
            logger.info(`Server running at http://localhost:${PORT}`);
        });
    } catch (error) {
        logger.error("Server startup failed:", { error: error.message });
        process.exit(1);
    }
};

startServer();
