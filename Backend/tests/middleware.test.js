const request = require("supertest");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const app = require("../app");
const User = require("../models/User");
const Task = require("../models/Task");
const roleMiddleware = require("../middleware/roleMiddleware");
const { connectTestDB, clearTestDB, disconnectTestDB } = require("./dbHelper");

describe("Authentication Middleware & Admin vs Member RBAC", () => {
    let member1;
    let member1Cookie;
    let member2;
    let member2Cookie;
    let adminUser;
    let adminCookie;

    beforeAll(async () => {
        await connectTestDB();
    });

    beforeEach(async () => {
        const reg1 = await request(app).post("/api/auth/register").send({
            name: "Member One",
            email: "m1@example.com",
            password: "Password123!"
        });
        member1 = reg1.body.user;
        member1Cookie = reg1.headers["set-cookie"];

        const reg2 = await request(app).post("/api/auth/register").send({
            name: "Member Two",
            email: "m2@example.com",
            password: "Password123!"
        });
        member2 = reg2.body.user;
        member2Cookie = reg2.headers["set-cookie"];

        adminUser = await User.create({
            name: "Admin",
            email: "admin@example.com",
            password: "Password123!",
            role: "admin"
        });
        const adminLogin = await request(app).post("/api/auth/login").send({
            email: "admin@example.com",
            password: "Password123!"
        });
        adminCookie = adminLogin.headers["set-cookie"];
    });

    afterEach(async () => {
        await clearTestDB();
        jest.restoreAllMocks();
    });

    afterAll(async () => {
        await disconnectTestDB();
    });

    describe("Authentication Middleware", () => {
        it("should allow access to protected route with a valid JWT cookie", async () => {
            const res = await request(app)
                .get("/api/auth/me")
                .set("Cookie", member1Cookie);

            expect(res.status).toBe(200);
            expect(res.body.user.email).toBe("m1@example.com");
        });

        it("should reject access without JWT with HTTP 401", async () => {
            const res = await request(app).get("/api/tasks");

            expect(res.status).toBe(401);
            expect(res.body.success).toBe(false);
        });

        it("should reject access with an invalid/tampered JWT with HTTP 401", async () => {
            const res = await request(app)
                .get("/api/auth/me")
                .set("Cookie", ["token=invalid.jwt.token"]);

            expect(res.status).toBe(401);
            expect(res.body.success).toBe(false);
        });

        it("should reject access with an expired JWT with HTTP 401", async () => {
            const expiredToken = jwt.sign(
                { id: member1._id, role: "member" },
                process.env.JWT_SECRET,
                { expiresIn: -10 }
            );

            const res = await request(app)
                .get("/api/auth/me")
                .set("Cookie", [`token=${expiredToken}`]);

            expect(res.status).toBe(401);
            expect(res.body.message).toMatch(/invalid or expired/i);
        });

        it("should reject JWT if the user no longer exists in MongoDB (401)", async () => {
            const orphanToken = jwt.sign(
                { id: new mongoose.Types.ObjectId(), role: "member" },
                process.env.JWT_SECRET,
                { expiresIn: "1h" }
            );

            const res = await request(app)
                .get("/api/auth/me")
                .set("Cookie", [`token=${orphanToken}`]);

            expect(res.status).toBe(401);
        });
    });

    describe("Role-Based Access Control (Admin vs Member)", () => {
        it("should allow admin to access admin-only user management routes", async () => {
            const usersRes = await request(app)
                .get("/api/users")
                .set("Cookie", adminCookie);
            expect(usersRes.status).toBe(200);
            expect(usersRes.body).toHaveLength(3);

            const adminAliasRes = await request(app)
                .get("/api/admin/users")
                .set("Cookie", adminCookie);
            expect(adminAliasRes.status).toBe(200);
        });

        it("should forbid member from accessing admin-only routes (403)", async () => {
            const res1 = await request(app)
                .get("/api/users")
                .set("Cookie", member1Cookie);
            expect(res1.status).toBe(403);

            const res2 = await request(app)
                .get("/api/admin/users")
                .set("Cookie", member1Cookie);
            expect(res2.status).toBe(403);
        });

        it("should prevent a member from changing their own role to admin (403)", async () => {
            const res = await request(app)
                .put(`/api/users/${member1._id}`)
                .set("Cookie", member1Cookie)
                .send({ role: "admin" });

            expect(res.status).toBe(403);
            const dbMember = await User.findById(member1._id);
            expect(dbMember.role).toBe("member");
        });

        it("should enforce task ownership: member can access own tasks but not another user's tasks", async () => {
            const taskM1 = await Task.create({ title: "M1 Only", user: member1._id });

            const ownRes = await request(app)
                .get(`/api/tasks/${taskM1._id}`)
                .set("Cookie", member1Cookie);
            expect(ownRes.status).toBe(200);

            const otherGet = await request(app)
                .get(`/api/tasks/${taskM1._id}`)
                .set("Cookie", member2Cookie);
            expect(otherGet.status).toBe(403);

            const otherPut = await request(app)
                .put(`/api/tasks/${taskM1._id}`)
                .set("Cookie", member2Cookie)
                .send({ title: "Tampered" });
            expect(otherPut.status).toBe(403);

            const otherDelete = await request(app)
                .delete(`/api/tasks/${taskM1._id}`)
                .set("Cookie", member2Cookie);
            expect(otherDelete.status).toBe(403);
        });

        it("should reject missing req.user inside roleMiddleware unit check (401)", () => {
            const middleware = roleMiddleware("admin");
            const req = {};
            const res = {
                status: jest.fn().mockReturnThis(),
                json: jest.fn()
            };
            const next = jest.fn();

            middleware(req, res, next);

            expect(res.status).toHaveBeenCalledWith(401);
            expect(next).not.toHaveBeenCalled();
        });
    });
});
