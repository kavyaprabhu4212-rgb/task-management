import { useEffect, useState } from "react";
import axiosInstance from "../api/axiosInstance";
import { useAuth } from "../context/AuthContext";

function AdminDashboard() {
    const { user: currentUser } = useAuth();

    const [users, setUsers] = useState([]);
    const [tasks, setTasks] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [newUser, setNewUser] = useState({
        name: "",
        email: "",
        password: "",
        role: "member"
    });
    const [creating, setCreating] = useState(false);

    const loadAdminData = async () => {
        try {
            setLoading(true);
            setError("");

            const [usersRes, tasksRes] = await Promise.all([
                axiosInstance.get("/api/users"),
                axiosInstance.get("/api/tasks")
            ]);

            setUsers(Array.isArray(usersRes.data) ? usersRes.data : []);
            const taskList = Array.isArray(tasksRes.data)
                ? tasksRes.data
                : (tasksRes.data?.tasks || []);
            setTasks(taskList);
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Failed to load admin dashboard data."
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        let ignore = false;

        const initLoad = async () => {
            try {
                const [usersRes, tasksRes] = await Promise.all([
                    axiosInstance.get("/api/users"),
                    axiosInstance.get("/api/tasks")
                ]);
                if (ignore) return;

                setUsers(Array.isArray(usersRes.data) ? usersRes.data : []);
                const taskList = Array.isArray(tasksRes.data)
                    ? tasksRes.data
                    : (tasksRes.data?.tasks || []);
                setTasks(taskList);
                setError("");
            } catch (err) {
                if (!ignore) {
                    setError(
                        err.response?.data?.message ||
                        "Failed to load admin dashboard data."
                    );
                }
            } finally {
                if (!ignore) {
                    setLoading(false);
                }
            }
        };

        initLoad();

        return () => {
            ignore = true;
        };
    }, []);

    const handleCreateUser = async (e) => {
        e.preventDefault();
        setError("");

        try {
            setCreating(true);
            await axiosInstance.post("/api/users", {
                name: newUser.name.trim(),
                email: newUser.email.trim().toLowerCase(),
                password: newUser.password,
                role: newUser.role
            });

            setNewUser({ name: "", email: "", password: "", role: "member" });
            await loadAdminData();
        } catch (err) {
            setError(err.response?.data?.message || "Failed to create user.");
        } finally {
            setCreating(false);
        }
    };

    const handleRoleToggle = async (targetUser) => {
        const nextRole = targetUser.role === "admin" ? "member" : "admin";
        try {
            await axiosInstance.put(`/api/users/${targetUser._id}`, {
                role: nextRole
            });
            await loadAdminData();
        } catch (err) {
            alert(err.response?.data?.message || "Failed to update role.");
        }
    };

    const handleDeleteUser = async (id) => {
        if (!window.confirm("Delete this user and all their tasks?")) return;

        try {
            await axiosInstance.delete(`/api/users/${id}`);
            await loadAdminData();
        } catch (err) {
            alert(err.response?.data?.message || "Failed to delete user.");
        }
    };

    const handleDeleteTask = async (taskId) => {
        if (!window.confirm("Delete this task?")) return;

        try {
            await axiosInstance.delete(`/api/tasks/${taskId}`);
            setTasks((prev) => prev.filter((t) => t._id !== taskId));
        } catch (err) {
            alert(err.response?.data?.message || "Failed to delete task.");
        }
    };

    const completedTasks = tasks.filter((t) => t.status === "Completed").length;

    return (
        <div className="page-container">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                <div>
                    <h1>Admin Dashboard</h1>
                    <p>Manage all workspace users and monitor all tasks.</p>
                </div>

                <button
                    type="button"
                    onClick={loadAdminData}
                    className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700"
                >
                    Refresh Data
                </button>
            </div>

            {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-4">
                    {error}
                </div>
            )}

            <div className="stats-grid">
                <div className="stat-card">
                    <h3>Total Users</h3>
                    <h1>{loading ? "..." : users.length}</h1>
                </div>

                <div className="stat-card">
                    <h3>Total Tasks</h3>
                    <h1>{loading ? "..." : tasks.length}</h1>
                </div>

                <div className="stat-card">
                    <h3>Completed Tasks</h3>
                    <h1>{loading ? "..." : completedTasks}</h1>
                </div>
            </div>

            {/* Create User (Admin) */}
            <form
                onSubmit={handleCreateUser}
                className="bg-white rounded-xl shadow-sm p-6 mt-8 space-y-4 max-w-2xl"
            >
                <h2 className="text-xl font-bold text-gray-800">
                    Create User Account
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <input
                        type="text"
                        value={newUser.name}
                        onChange={(e) =>
                            setNewUser((p) => ({ ...p, name: e.target.value }))
                        }
                        placeholder="Full Name"
                        required
                        className="border p-3 rounded-lg"
                    />
                    <input
                        type="email"
                        value={newUser.email}
                        onChange={(e) =>
                            setNewUser((p) => ({ ...p, email: e.target.value }))
                        }
                        placeholder="Email Address"
                        required
                        className="border p-3 rounded-lg"
                    />
                    <input
                        type="password"
                        value={newUser.password}
                        onChange={(e) =>
                            setNewUser((p) => ({ ...p, password: e.target.value }))
                        }
                        placeholder="Password (min 6 chars)"
                        required
                        className="border p-3 rounded-lg"
                    />
                    <select
                        value={newUser.role}
                        onChange={(e) =>
                            setNewUser((p) => ({ ...p, role: e.target.value }))
                        }
                        className="border p-3 rounded-lg"
                    >
                        <option value="member">Member</option>
                        <option value="admin">Admin</option>
                    </select>
                </div>

                <button
                    type="submit"
                    disabled={creating}
                    className="bg-indigo-600 text-white px-5 py-2.5 rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-50"
                >
                    {creating ? "Creating..." : "Create User"}
                </button>
            </form>

            {/* Users Table */}
            <div className="bg-white rounded-xl shadow-sm p-6 mt-8">
                <h2 className="text-xl font-bold text-gray-800 mb-4">
                    All Users ({users.length})
                </h2>

                {loading ? (
                    <p className="text-gray-500">Loading users...</p>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {users.map((u) => {
                            const isSelf = String(u._id) === String(currentUser?._id);
                            return (
                                <div
                                    key={u._id}
                                    className="border border-gray-200 rounded-xl p-4"
                                >
                                    <div className="flex items-center justify-between mb-1">
                                        <h3 className="font-bold text-gray-800">
                                            {u.name}
                                        </h3>
                                        <span
                                            className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                                                u.role === "admin"
                                                    ? "bg-purple-100 text-purple-800"
                                                    : "bg-blue-100 text-blue-800"
                                            }`}
                                        >
                                            {u.role}
                                        </span>
                                    </div>
                                    <p className="text-sm text-gray-600 mb-4">
                                        {u.email}
                                    </p>

                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => handleRoleToggle(u)}
                                            disabled={isSelf}
                                            className="flex-1 bg-amber-500 text-white py-1.5 px-3 rounded-lg text-xs font-medium hover:bg-amber-600 disabled:opacity-40"
                                        >
                                            Make {u.role === "admin" ? "Member" : "Admin"}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteUser(u._id)}
                                            disabled={isSelf}
                                            className="bg-red-600 text-white py-1.5 px-3 rounded-lg text-xs font-medium hover:bg-red-700 disabled:opacity-40"
                                        >
                                            Delete
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* All Tasks Overview */}
            <div className="bg-white rounded-xl shadow-sm p-6 mt-8">
                <h2 className="text-xl font-bold text-gray-800 mb-4">
                    All Workspace Tasks ({tasks.length})
                </h2>

                {loading ? (
                    <p className="text-gray-500">Loading tasks...</p>
                ) : tasks.length === 0 ? (
                    <p className="text-gray-500">No tasks available.</p>
                ) : (
                    <div className="space-y-3">
                        {tasks.map((task) => (
                            <div
                                key={task._id}
                                className="flex flex-wrap items-center justify-between gap-4 border border-gray-100 rounded-lg p-4"
                            >
                                <div>
                                    <h3 className="font-semibold text-gray-800">
                                        {task.title}
                                    </h3>
                                    <p className="text-xs text-gray-500">
                                        Owner: {task.user?.name || "Unknown"} ({task.user?.email || "N/A"}) • Status: {task.status} • Priority: {task.priority}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => handleDeleteTask(task._id)}
                                    className="bg-red-600 text-white px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-red-700"
                                >
                                    Delete
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

export default AdminDashboard;
