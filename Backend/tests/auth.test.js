process.stderr.write("[auth.test] 1: loading supertest/jwt/bcrypt\n");
const request = require("supertest");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");

process.stderr.write("[auth.test] 2: loading app\n");
const app = require("../app");
process.stderr.write("[auth.test] 3: loading User & dbHelper\n");
const User = require("../models/User");
const { connectTestDB, clearTestDB, disconnectTestDB } = require("./dbHelper");
process.stderr.write("[auth.test] 4: modules loaded\n");

describe("Authentication Routes (/api/auth)", () => {
    beforeAll(async () => {
        await connectTestDB();
    });

    afterEach(async () => {
        await clearTestDB();
        jest.restoreAllMocks();
    });

    afterAll(async () => {
        await disconnectTestDB();
    });

    const validUser = {
        name: "Alice Johnson",
        email: "alice@example.com",
        password: "Password123!"
    };

    describe("POST /api/auth/register", () => {
        it("should register a new user with valid name, email, and password", async () => {
            const res = await request(app)
                .post("/api/auth/register")
                .send(validUser);

            expect(res.status).toBe(201);
            expect(res.body.success).toBe(true);
            expect(res.body.user).toBeDefined();
            expect(res.body.user.name).toBe("Alice Johnson");
            expect(res.body.user.email).toBe("alice@example.com");
            expect(res.body.user.password).toBeUndefined();
            expect(res.headers["set-cookie"]).toBeDefined();
        });

        it("should reject registration with an already existing email (409)", async () => {
            await request(app).post("/api/auth/register").send(validUser);

            const res = await request(app)
                .post("/api/auth/register")
                .send(validUser);

            expect(res.status).toBe(409);
            expect(res.body.success).toBe(false);
            expect(res.body.message).toMatch(/already registered/i);
        });

        it("should reject registration without a name (400)", async () => {
            const res = await request(app)
                .post("/api/auth/register")
                .send({ email: "noname@example.com", password: "Password123!" });

            expect(res.status).toBe(400);
            expect(res.body.success).toBe(false);
        });

        it("should reject registration without an email (400)", async () => {
            const res = await request(app)
                .post("/api/auth/register")
                .send({ name: "Bob", password: "Password123!" });

            expect(res.status).toBe(400);
            expect(res.body.success).toBe(false);
        });

        it("should reject registration without a password (400)", async () => {
            const res = await request(app)
                .post("/api/auth/register")
                .send({ name: "Bob", email: "bob@example.com" });

            expect(res.status).toBe(400);
            expect(res.body.success).toBe(false);
        });

        it("should reject registration with an invalid email format (400)", async () => {
            const res = await request(app)
                .post("/api/auth/register")
                .send({
                    name: "Bob",
                    email: "not-an-email",
                    password: "Password123!"
                });

            expect(res.status).toBe(400);
            expect(res.body.success).toBe(false);
            expect(res.body.message).toMatch(/valid email/i);
        });

        it("should reject short name or short password (400)", async () => {
            const shortName = await request(app)
                .post("/api/auth/register")
                .send({ name: "A", email: "a@example.com", password: "Password123!" });
            expect(shortName.status).toBe(400);

            const shortPassword = await request(app)
                .post("/api/auth/register")
                .send({ name: "Alice", email: "a@example.com", password: "123" });
            expect(shortPassword.status).toBe(400);
        });

        it("should hash the password before saving in MongoDB", async () => {
            await request(app).post("/api/auth/register").send(validUser);

            const savedUser = await User.findOne({ email: validUser.email }).select("+password");
            expect(savedUser).not.toBeNull();
            expect(savedUser.password).not.toBe(validUser.password);
            const matches = await bcrypt.compare(validUser.password, savedUser.password);
            expect(matches).toBe(true);
        });

        it("should assign the default role as 'member'", async () => {
            const res = await request(app)
                .post("/api/auth/register")
                .send(validUser);

            expect(res.status).toBe(201);
            expect(res.body.user.role).toBe("member");

            const savedUser = await User.findOne({ email: validUser.email });
            expect(savedUser.role).toBe("member");
        });

        it("should prevent public registration from assigning admin privileges", async () => {
            const res = await request(app)
                .post("/api/auth/register")
                .send({ ...validUser, role: "admin" });

            expect(res.status).toBe(201);
            expect(res.body.user.role).toBe("member");

            const savedUser = await User.findOne({ email: validUser.email });
            expect(savedUser.role).toBe("member");
        });
    });

    describe("POST /api/auth/login", () => {
        beforeEach(async () => {
            await User.create({
                name: validUser.name,
                email: validUser.email,
                password: validUser.password,
                role: "member"
            });
        });

        it("should login with valid credentials, issue JWT in an HttpOnly cookie, and omit password", async () => {
            const res = await request(app)
                .post("/api/auth/login")
                .send({
                    email: validUser.email,
                    password: validUser.password
                });

            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.user.email).toBe(validUser.email);
            expect(res.body.user.password).toBeUndefined();
            expect(JSON.stringify(res.body)).not.toContain("$2");

            const setCookie = res.headers["set-cookie"] || [];
            const tokenCookie = setCookie.find((c) => c.startsWith("token="));
            expect(tokenCookie).toBeDefined();
            expect(tokenCookie.toLowerCase()).toContain("httponly");

            const tokenValue = tokenCookie.split(";")[0].split("=")[1];
            const decoded = jwt.verify(tokenValue, process.env.JWT_SECRET);
            expect(decoded.id).toBeDefined();
        });

        it("should reject login with an incorrect password (401)", async () => {
            const res = await request(app)
                .post("/api/auth/login")
                .send({
                    email: validUser.email,
                    password: "WrongPassword!"
                });

            expect(res.status).toBe(401);
            expect(res.body.success).toBe(false);
        });

        it("should reject login with an unregistered email (401)", async () => {
            const res = await request(app)
                .post("/api/auth/login")
                .send({
                    email: "missing@example.com",
                    password: validUser.password
                });

            expect(res.status).toBe(401);
            expect(res.body.success).toBe(false);
        });

        it("should reject login without email (400)", async () => {
            const res = await request(app)
                .post("/api/auth/login")
                .send({ password: validUser.password });

            expect(res.status).toBe(400);
            expect(res.body.success).toBe(false);
        });

        it("should reject login without password (400)", async () => {
            const res = await request(app)
                .post("/api/auth/login")
                .send({ email: validUser.email });

            expect(res.status).toBe(400);
            expect(res.body.success).toBe(false);
        });
    });

    describe("POST /api/auth/logout", () => {
        it("should log out successfully and clear the authentication cookie", async () => {
            const loginRes = await request(app)
                .post("/api/auth/register")
                .send(validUser);
            const cookie = loginRes.headers["set-cookie"];

            const res = await request(app)
                .post("/api/auth/logout")
                .set("Cookie", cookie);

            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.message).toMatch(/logged out/i);

            const clearedCookie = (res.headers["set-cookie"] || []).find((c) =>
                c.startsWith("token=")
            );
            expect(clearedCookie).toBeDefined();
            expect(clearedCookie).toContain("token=;");
        });
    });

    describe("GET /api/auth/me", () => {
        it("should return the current authenticated user without password hash", async () => {
            const regRes = await request(app)
                .post("/api/auth/register")
                .send(validUser);
            const cookie = regRes.headers["set-cookie"];

            const res = await request(app)
                .get("/api/auth/me")
                .set("Cookie", cookie);

            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.user.email).toBe(validUser.email);
            expect(res.body.user.role).toBe("member");
            expect(res.body.user.password).toBeUndefined();
        });

        it("should reject unauthenticated requests with 401", async () => {
            const res = await request(app).get("/api/auth/me");

            expect(res.status).toBe(401);
            expect(res.body.success).toBe(false);
        });
    });
});
