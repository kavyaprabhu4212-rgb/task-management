import { useEffect, useState } from "react";
import axiosInstance from "../api/axiosInstance";
import TaskAISummary from "../components/ai/TaskAISummary";

function Tasks() {
    const [tasks, setTasks] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [editingTask, setEditingTask] = useState(null);

    // Fetch all tasks
    const fetchTasks = async () => {
        try {
            setLoading(true);
            setError("");

            const response = await axiosInstance.get("/api/tasks");
            const taskList = Array.isArray(response.data)
                ? response.data
                : (response.data?.tasks || []);

            setTasks(taskList);
        } catch (err) {
            console.error("Fetch Tasks Error:", err);

            setError(
                err.response?.data?.message ||
                "Unable to fetch tasks. Please try again."
            );
        } finally {
            setLoading(false);
        }
    };

    // Load tasks when page opens
    useEffect(() => {
        let ignore = false;

        const loadInitialTasks = async () => {
            try {
                const response = await axiosInstance.get("/api/tasks");
                if (!ignore) {
                    const taskList = Array.isArray(response.data)
                        ? response.data
                        : (response.data?.tasks || []);
                    setTasks(taskList);
                    setError("");
                }
            } catch (err) {
                console.error("Fetch Tasks Error:", err);
                if (!ignore) {
                    setError(
                        err.response?.data?.message ||
                        "Unable to fetch tasks. Please try again."
                    );
                }
            } finally {
                if (!ignore) {
                    setLoading(false);
                }
            }
        };

        loadInitialTasks();

        return () => {
            ignore = true;
        };
    }, []);

    // Delete task
    const deleteTask = async (id) => {
        const confirmDelete = window.confirm(
            "Are you sure you want to delete this task?"
        );

        if (!confirmDelete) return;

        try {
            await axiosInstance.delete(`/api/tasks/${id}`);

            alert("Task deleted successfully!");

            setTasks((previousTasks) =>
                previousTasks.filter((task) => task._id !== id)
            );
        } catch (err) {
            console.error("Delete Task Error:", err);

            alert(
                err.response?.data?.message ||
                "Failed to delete task."
            );
        }
    };

    // Open edit form
    const handleEdit = (task) => {
        const hasValidDate =
            task.dueDate && !isNaN(Date.parse(task.dueDate));

        setEditingTask({
            _id: task._id,
            title: task.title || "",
            description: task.description || "",
            status: task.status || "Pending",
            priority: task.priority || "Medium",
            dueDate: hasValidDate
                ? new Date(task.dueDate).toISOString().split("T")[0]
                : ""
        });
    };

    // Handle edit form changes
    const handleEditChange = (e) => {
        const { name, value } = e.target;

        setEditingTask((previousTask) => ({
            ...previousTask,
            [name]: value
        }));
    };

    // Update task
    const updateTask = async (e) => {
        e.preventDefault();

        if (!editingTask.title.trim()) {
            alert("Task title cannot be empty.");
            return;
        }

        try {
            const { _id, dueDate, ...updatedData } = editingTask;

            await axiosInstance.put(
                `/api/tasks/${_id}`,
                {
                    ...updatedData,
                    title: updatedData.title.trim(),
                    description: updatedData.description.trim(),
                    dueDate: dueDate || null
                }
            );

            alert("Task updated successfully!");

            setEditingTask(null);

            await fetchTasks();
        } catch (err) {
            console.error("Update Task Error:", err);

            alert(
                err.response?.data?.message ||
                "Failed to update task."
            );
        }
    };

    // Loading screen
    if (loading) {
        return (
            <div className="min-h-screen flex justify-center items-center">
                <p className="text-lg font-semibold">
                    Loading tasks...
                </p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-100 p-6">

            <div className="max-w-6xl mx-auto">

                {/* Page Heading */}
                <div className="flex justify-between items-center mb-8">

                    <h1 className="text-3xl font-bold text-gray-800">
                        My Tasks
                    </h1>

                    <button
                        onClick={fetchTasks}
                        className="bg-blue-600 text-white px-5 py-2 rounded-lg hover:bg-blue-700"
                    >
                        Refresh
                    </button>

                </div>

                {/* Error Message */}
                {error && (
                    <div className="bg-red-100 text-red-700 p-4 rounded-lg mb-5">
                        {error}
                    </div>
                )}

                {/* Edit Task Form */}
                {editingTask && (
                    <div className="bg-white p-6 rounded-xl shadow-md mb-8">

                        <h2 className="text-xl font-bold mb-5">
                            Edit Task
                        </h2>

                        <form onSubmit={updateTask}>

                            <div className="mb-4">
                                <label className="block font-semibold mb-2">
                                    Task Title
                                </label>

                                <input
                                    type="text"
                                    name="title"
                                    value={editingTask.title}
                                    onChange={handleEditChange}
                                    required
                                    className="w-full border p-3 rounded-lg"
                                />
                            </div>

                            <div className="mb-4">
                                <label className="block font-semibold mb-2">
                                    Description
                                </label>

                                <textarea
                                    name="description"
                                    value={editingTask.description}
                                    onChange={handleEditChange}
                                    className="w-full border p-3 rounded-lg"
                                    rows="3"
                                />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">

                                <div>
                                    <label className="block font-semibold mb-2">
                                        Status
                                    </label>

                                    <select
                                        name="status"
                                        value={editingTask.status}
                                        onChange={handleEditChange}
                                        className="w-full border p-3 rounded-lg"
                                    >
                                        <option value="Pending">Pending</option>
                                        <option value="In Progress">In Progress</option>
                                        <option value="Completed">Completed</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block font-semibold mb-2">
                                        Priority
                                    </label>

                                    <select
                                        name="priority"
                                        value={editingTask.priority}
                                        onChange={handleEditChange}
                                        className="w-full border p-3 rounded-lg"
                                    >
                                        <option value="Low">Low</option>
                                        <option value="Medium">Medium</option>
                                        <option value="High">High</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block font-semibold mb-2">
                                        Due Date
                                    </label>

                                    <input
                                        type="date"
                                        name="dueDate"
                                        value={editingTask.dueDate}
                                        onChange={handleEditChange}
                                        className="w-full border p-3 rounded-lg"
                                    />
                                </div>

                            </div>

                            <div className="flex gap-3">

                                <button
                                    type="submit"
                                    className="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700"
                                >
                                    Save Changes
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setEditingTask(null)}
                                    className="bg-gray-500 text-white px-6 py-2 rounded-lg hover:bg-gray-600"
                                >
                                    Cancel
                                </button>

                            </div>

                        </form>
                    </div>
                )}

                {/* Empty Tasks */}
                {tasks.length === 0 && !error && (
                    <div className="bg-white p-8 rounded-xl text-center shadow">
                        <h2 className="text-xl font-semibold text-gray-700">
                            No tasks found
                        </h2>

                        <p className="text-gray-500 mt-2">
                            Create your first task to see it here.
                        </p>
                    </div>
                )}

                {/* Task Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

                    {tasks.map((task) => (

                        <div
                            key={task._id}
                            className="bg-white rounded-xl shadow-md p-6"
                        >

                            <h2 className="text-xl font-bold text-gray-800 mb-3">
                                {task.title}
                            </h2>

                            <p className="text-gray-600 mb-4">
                                {task.description || "No description"}
                            </p>

                            {/* Task Attachment */}
                            {task.attachment?.url && (
                                <div className="mb-4">

                                    <p className="font-semibold mb-2">
                                        Task Attachment
                                    </p>

                                    <a
                                        href={task.attachment.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                    >
                                        <img
                                            src={task.attachment.url}
                                            alt={`${task.title} attachment`}
                                            className="w-full h-48 object-cover rounded-lg border"
                                        />
                                    </a>

                                </div>
                            )}

                            {/* Status */}
                            <p className="mb-2">
                                <span className="font-semibold">
                                    Status:
                                </span>{" "}
                                {task.status}
                            </p>

                            {/* Priority */}
                            <p className="mb-2">
                                <span className="font-semibold">
                                    Priority:
                                </span>{" "}
                                {task.priority}
                            </p>

                            {/* Due Date */}
                            <p className="mb-2">
                                <span className="font-semibold">
                                    Due Date:
                                </span>{" "}
                                {task.dueDate
                                    ? new Date(task.dueDate).toLocaleDateString()
                                    : "Not specified"}
                            </p>

                            {/* Assigned User */}
                            <p className="mb-5">
                                <span className="font-semibold">
                                    Assigned To:
                                </span>{" "}
                                {task.user?.name || "Unknown"}
                            </p>

                            {/* Action Buttons */}
                            <div className="flex gap-3">

                                <button
                                    onClick={() => handleEdit(task)}
                                    className="flex-1 bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700"
                                >
                                    Edit
                                </button>

                                <button
                                    onClick={() => deleteTask(task._id)}
                                    className="flex-1 bg-red-600 text-white py-2 rounded-lg hover:bg-red-700"
                                >
                                    Delete
                                </button>

                            </div>

                            {/* AI Task Auto-Summarizer */}
                            <TaskAISummary taskId={task._id} />

                        </div>

                    ))}

                </div>

            </div>

        </div>
    );
}

export default Tasks;