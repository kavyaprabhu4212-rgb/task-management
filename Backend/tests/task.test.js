const request = require("supertest");
const mongoose = require("mongoose");

const app = require("../app");
const User = require("../models/User");
const Task = require("../models/Task");
const { connectTestDB, clearTestDB, disconnectTestDB } = require("./dbHelper");

describe("Task CRUD Routes (/api/tasks)", () => {
    let member1;
    let member1Cookie;
    let member2;
    let member2Cookie;
    let adminUser;
    let adminCookie;

    const registerAndGetCookie = async (userData) => {
        const res = await request(app).post("/api/auth/register").send(userData);
        return {
            user: res.body.user,
            cookie: res.headers["set-cookie"]
        };
    };

    beforeAll(async () => {
        await connectTestDB();
    });

    beforeEach(async () => {
        const m1 = await registerAndGetCookie({
            name: "Member One",
            email: "member1@example.com",
            password: "Password123!"
        });
        member1 = m1.user;
        member1Cookie = m1.cookie;

        const m2 = await registerAndGetCookie({
            name: "Member Two",
            email: "member2@example.com",
            password: "Password123!"
        });
        member2 = m2.user;
        member2Cookie = m2.cookie;

        adminUser = await User.create({
            name: "Admin User",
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

    describe("POST /api/tasks", () => {
        it("should create a task with valid data and save it in MongoDB associated with the authenticated user", async () => {
            const res = await request(app)
                .post("/api/tasks")
                .set("Cookie", member1Cookie)
                .send({
                    title: "  Write Jest Tests  ",
                    description: "Add full coverage",
                    status: "In Progress",
                    priority: "High",
                    dueDate: "2026-12-20",
                    user: member2._id // Member attempting to assign to someone else must be ignored
                });

            expect(res.status).toBe(201);
            expect(res.body.success).toBe(true);
            expect(res.body.task.title).toBe("Write Jest Tests");
            expect(String(res.body.task.user._id)).toBe(String(member1._id));

            const dbTask = await Task.findById(res.body.task._id);
            expect(dbTask).not.toBeNull();
            expect(String(dbTask.user)).toBe(String(member1._id));
        });

        it("should allow an admin to create and assign a task to a specific user", async () => {
            const res = await request(app)
                .post("/api/tasks")
                .set("Cookie", adminCookie)
                .send({
                    title: "Assigned Task",
                    priority: "Medium",
                    user: member2._id
                });

            expect(res.status).toBe(201);
            expect(String(res.body.task.user._id)).toBe(String(member2._id));
        });

        it("should reject missing title (400)", async () => {
            const res = await request(app)
                .post("/api/tasks")
                .set("Cookie", member1Cookie)
                .send({ description: "No title" });

            expect(res.status).toBe(400);
            expect(res.body.success).toBe(false);
        });

        it("should reject invalid task data (status, priority, dueDate) (400)", async () => {
            const badStatus = await request(app)
                .post("/api/tasks")
                .set("Cookie", member1Cookie)
                .send({ title: "Task", status: "Unknown" });
            expect(badStatus.status).toBe(400);

            const badPriority = await request(app)
                .post("/api/tasks")
                .set("Cookie", member1Cookie)
                .send({ title: "Task", priority: "Urgent" });
            expect(badPriority.status).toBe(400);

            const badDate = await request(app)
                .post("/api/tasks")
                .set("Cookie", member1Cookie)
                .send({ title: "Task", dueDate: "not-a-date" });
            expect(badDate.status).toBe(400);
        });

        it("should reject unauthenticated task creation (401)", async () => {
            const res = await request(app)
                .post("/api/tasks")
                .send({ title: "Unauth Task" });

            expect(res.status).toBe(401);
        });
    });

    describe("GET /api/tasks", () => {
        beforeEach(async () => {
            await Task.create({ title: "M1 Task", user: member1._id });
            await Task.create({ title: "M2 Task", user: member2._id });
        });

        it("should retrieve only the authenticated member's own tasks", async () => {
            const res = await request(app)
                .get("/api/tasks")
                .set("Cookie", member1Cookie);

            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.tasks).toHaveLength(1);
            expect(res.body.tasks[0].title).toBe("M1 Task");
        });

        it("should allow admins to view all tasks across users", async () => {
            const res = await request(app)
                .get("/api/tasks")
                .set("Cookie", adminCookie);

            expect(res.status).toBe(200);
            expect(res.body.tasks).toHaveLength(2);
        });

        it("should reject unauthenticated requests (401)", async () => {
            const res = await request(app).get("/api/tasks");
            expect(res.status).toBe(401);
        });
    });

    describe("GET /api/tasks/:id", () => {
        let m1Task;

        beforeEach(async () => {
            m1Task = await Task.create({ title: "Private M1 Task", user: member1._id });
        });

        it("should retrieve an existing task for its owner", async () => {
            const res = await request(app)
                .get(`/api/tasks/${m1Task._id}`)
                .set("Cookie", member1Cookie);

            expect(res.status).toBe(200);
            expect(res.body.task.title).toBe("Private M1 Task");
        });

        it("should allow an admin to retrieve any user's task", async () => {
            const res = await request(app)
                .get(`/api/tasks/${m1Task._id}`)
                .set("Cookie", adminCookie);

            expect(res.status).toBe(200);
            expect(res.body.task.title).toBe("Private M1 Task");
        });

        it("should return 404 for a nonexistent task", async () => {
            const fakeId = new mongoose.Types.ObjectId();
            const res = await request(app)
                .get(`/api/tasks/${fakeId}`)
                .set("Cookie", member1Cookie);

            expect(res.status).toBe(404);
        });

        it("should return 400 for an invalid MongoDB ObjectId", async () => {
            const res = await request(app)
                .get("/api/tasks/invalid-id-123")
                .set("Cookie", member1Cookie);

            expect(res.status).toBe(400);
        });

        it("should prevent members from accessing another user's task (403)", async () => {
            const res = await request(app)
                .get(`/api/tasks/${m1Task._id}`)
                .set("Cookie", member2Cookie);

            expect(res.status).toBe(403);
        });
    });

    describe("PUT /api/tasks/:id", () => {
        let m1Task;

        beforeEach(async () => {
            m1Task = await Task.create({
                title: "Initial Title",
                description: "Initial Desc",
                status: "Pending",
                priority: "Low",
                user: member1._id
            });
        });

        it("should update task title, description, status, priority, and due date", async () => {
            const res = await request(app)
                .put(`/api/tasks/${m1Task._id}`)
                .set("Cookie", member1Cookie)
                .send({
                    title: "Updated Title",
                    description: "Updated Desc",
                    status: "Completed",
                    priority: "High",
                    dueDate: "2026-12-30"
                });

            expect(res.status).toBe(200);
            expect(res.body.task.title).toBe("Updated Title");
            expect(res.body.task.description).toBe("Updated Desc");
            expect(res.body.task.status).toBe("Completed");
            expect(res.body.task.priority).toBe("High");
            expect(res.body.task.dueDate).toContain("2026-12-30");
        });

        it("should reject invalid task data or empty update payload (400)", async () => {
            const badStatus = await request(app)
                .put(`/api/tasks/${m1Task._id}`)
                .set("Cookie", member1Cookie)
                .send({ status: "InvalidStatus" });
            expect(badStatus.status).toBe(400);

            const emptyBody = await request(app)
                .put(`/api/tasks/${m1Task._id}`)
                .set("Cookie", member1Cookie)
                .send({});
            expect(emptyBody.status).toBe(400);
        });

        it("should return 404 for a nonexistent task", async () => {
            const fakeId = new mongoose.Types.ObjectId();
            const res = await request(app)
                .put(`/api/tasks/${fakeId}`)
                .set("Cookie", member1Cookie)
                .send({ title: "Updated" });

            expect(res.status).toBe(404);
        });

        it("should prevent members from updating another user's task (403)", async () => {
            const res = await request(app)
                .put(`/api/tasks/${m1Task._id}`)
                .set("Cookie", member2Cookie)
                .send({ title: "Hacked Title" });

            expect(res.status).toBe(403);
        });

        it("should reject unauthenticated requests (401)", async () => {
            const res = await request(app)
                .put(`/api/tasks/${m1Task._id}`)
                .send({ title: "No Auth" });

            expect(res.status).toBe(401);
        });
    });

    describe("DELETE /api/tasks/:id", () => {
        let m1Task;

        beforeEach(async () => {
            m1Task = await Task.create({ title: "Delete Me", user: member1._id });
        });

        it("should delete an existing task and remove it from MongoDB", async () => {
            const res = await request(app)
                .delete(`/api/tasks/${m1Task._id}`)
                .set("Cookie", member1Cookie);

            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);

            const deleted = await Task.findById(m1Task._id);
            expect(deleted).toBeNull();
        });

        it("should return 404 for a nonexistent task", async () => {
            const fakeId = new mongoose.Types.ObjectId();
            const res = await request(app)
                .delete(`/api/tasks/${fakeId}`)
                .set("Cookie", member1Cookie);

            expect(res.status).toBe(404);
        });

        it("should prevent members from deleting another user's task (403)", async () => {
            const res = await request(app)
                .delete(`/api/tasks/${m1Task._id}`)
                .set("Cookie", member2Cookie);

            expect(res.status).toBe(403);
            const stillExists = await Task.findById(m1Task._id);
            expect(stillExists).not.toBeNull();
        });

        it("should allow an admin to delete another user's task", async () => {
            const res = await request(app)
                .delete(`/api/tasks/${m1Task._id}`)
                .set("Cookie", adminCookie);

            expect(res.status).toBe(200);
            expect(await Task.findById(m1Task._id)).toBeNull();
        });

        it("should reject unauthenticated requests (401)", async () => {
            const res = await request(app).delete(`/api/tasks/${m1Task._id}`);
            expect(res.status).toBe(401);
        });
    });

    describe("Global Error Handling & Status Codes", () => {
        it("should return 404 for unknown routes without leaking stack traces", async () => {
            const res = await request(app).get("/api/does-not-exist");

            expect(res.status).toBe(404);
            expect(res.body.success).toBe(false);
            expect(res.body.stack).toBeUndefined();
        });

        it("should return 400 for malformed JSON payloads", async () => {
            const res = await request(app)
                .post("/api/auth/login")
                .set("Content-Type", "application/json")
                .send("{invalidJson");

            expect(res.status).toBe(400);
            expect(res.body.success).toBe(false);
        });

        it("should return 500 without exposing stack traces or credentials on unexpected server errors", async () => {
            jest.spyOn(Task, "find").mockImplementation(() => {
                throw new Error("Simulated unexpected database crash");
            });

            const res = await request(app)
                .get("/api/tasks")
                .set("Cookie", member1Cookie);

            expect(res.status).toBe(500);
            expect(res.body.success).toBe(false);
            expect(res.body.message).toBe("Internal Server Error");
            expect(res.body.stack).toBeUndefined();
        });
    });
});
