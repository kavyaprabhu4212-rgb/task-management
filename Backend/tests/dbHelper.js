const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

let mongoServer;

const connectTestDB = async () => {
    process.stderr.write("[dbHelper] creating MongoMemoryServer...\n");
    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();
    process.stderr.write("[dbHelper] connecting mongoose to " + uri + "\n");
    await mongoose.connect(uri);
    process.stderr.write("[dbHelper] mongoose connected!\n");
};

const clearTestDB = async () => {
    const collections = mongoose.connection.collections;
    for (const key of Object.keys(collections)) {
        await collections[key].deleteMany({});
    }
};

const disconnectTestDB = async () => {
    if (mongoose.connection.readyState !== 0) {
        await mongoose.connection.dropDatabase();
        await mongoose.connection.close();
    }
    if (mongoServer) {
        await mongoServer.stop();
        mongoServer = null;
    }
};

module.exports = {
    connectTestDB,
    clearTestDB,
    disconnectTestDB
};
