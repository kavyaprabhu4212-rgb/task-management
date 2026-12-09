import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axiosInstance from "../api/axiosInstance";
import { useAuth } from "../context/AuthContext";

function MemberDashboard() {
    const { user } = useAuth();

    const [tasks, setTasks] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let ignore = false;

        const fetchMyTasks = async () => {
            try {
                const response = await axiosInstance.get("/api/tasks");
                if (ignore) return;

                const taskList = Array.isArray(response.data)
                    ? response.data
                    : (response.data?.tasks || []);
                setTasks(taskList);
                setError("");
            } catch (err) {
                if (!ignore) {
                    setError(
                        err.response?.data?.message ||
                        "Unable to load your tasks."
                    );
                }
            } finally {
                if (!ignore) {
                    setLoading(false);
                }
            }
        };

        fetchMyTasks();

        return () => {
            ignore = true;
        };
    }, []);

    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === "Completed").length;
    const pending = tasks.filter((t) => t.status !== "Completed").length;

    return (
        <div className="page-container">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                <div>
                    <h1>Member Dashboard</h1>
                    <p>Welcome back, {user?.name || "Member"}! Here are your tasks.</p>
                </div>

                <div className="flex gap-3">
                    <Link
                        to="/create-task"
                        className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700"
                    >
                        + Create Task
                    </Link>
                    <Link
                        to="/tasks"
                        className="bg-white border border-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-50"
                    >
                        View All My Tasks
                    </Link>
                </div>
            </div>

            {error && (
                <p className="text-red-600 bg-red-50 border border-red-200 rounded-lg p-3 mb-4">
                    {error}
                </p>
            )}

            <div className="stats-grid">
                <div className="stat-card">
                    <h3>My Total Tasks</h3>
                    <h1>{loading ? "..." : total}</h1>
                </div>

                <div className="stat-card">
                    <h3>Completed</h3>
                    <h1>{loading ? "..." : completed}</h1>
                </div>

                <div className="stat-card">
                    <h3>Pending / In Progress</h3>
                    <h1>{loading ? "..." : pending}</h1>
                </div>
            </div>

            <div className="mt-8 bg-white rounded-xl shadow-sm p-6">
                <h2 className="text-xl font-bold text-gray-800 mb-4">
                    Recent Tasks
                </h2>

                {loading ? (
                    <p className="text-gray-500">Loading tasks...</p>
                ) : tasks.length === 0 ? (
                    <p className="text-gray-500">
                        You don&apos;t have any tasks yet. Create your first task!
                    </p>
                ) : (
                    <div className="space-y-3">
                        {tasks.slice(0, 5).map((task) => (
                            <div
                                key={task._id}
                                className="flex flex-wrap items-center justify-between gap-3 p-4 border border-gray-100 rounded-lg"
                            >
                                <div>
                                    <h3 className="font-semibold text-gray-800">
                                        {task.title}
                                    </h3>
                                    <p className="text-sm text-gray-500">
                                        {task.description || "No description"}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 text-xs font-semibold">
                                    <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700">
                                        {task.status}
                                    </span>
                                    <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-700">
                                        {task.priority}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

export default MemberDashboard;
