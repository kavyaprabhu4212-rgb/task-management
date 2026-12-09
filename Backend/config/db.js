const dns = require("dns");
const mongoose = require("mongoose");

const configureDnsFallback = () => {
    const servers = dns.getServers();
    const onlyLoopback =
        servers.length === 0 ||
        servers.every((server) => server === "127.0.0.1" || server === "::1");

    // Node's c-ares resolver falls back to 127.0.0.1 on some Windows setups, causing querySrv ECONNREFUSED
    if (onlyLoopback) {
        dns.setServers(["8.8.8.8", "1.1.1.1"]);
    }
};

const connectDB = async () => {
    try {
        if (!process.env.MONGO_URI) {
            throw new Error("MONGO_URI is not defined in environment variables");
        }

        configureDnsFallback();

        const conn = await mongoose.connect(process.env.MONGO_URI, {
            serverSelectionTimeoutMS: 10000
        });

        console.log(`MongoDB Connected: ${conn.connection.host}`);
    } catch (error) {
        console.error("MongoDB Connection Failed:", error.message);
        process.exit(1);
    }
};

module.exports = connectDB;