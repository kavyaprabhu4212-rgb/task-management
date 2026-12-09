import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axiosInstance from "../api/axiosInstance";
import { useAuth } from "../context/AuthContext";

function CreateTask() {
    const navigate = useNavigate();
    const { user: currentUser } = useAuth();
    const isAdmin = currentUser?.role === "admin";

    const [task, setTask] = useState({
        title: "",
        description: "",
        status: "Pending",
        priority: "Medium",
        dueDate: "",
        user: ""
    });

    const [users, setUsers] = useState([]);
    const [loadingUsers, setLoadingUsers] = useState(isAdmin);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    // Attachment states
    const [selectedFile, setSelectedFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState("");

    const displayedUsers = isAdmin
        ? users
        : (currentUser ? [currentUser] : []);
    const selectedUserId = isAdmin
        ? (task.user || currentUser?._id || users[0]?._id || "")
        : (currentUser?._id || "");

    // Load users only for admins; members automatically own their own tasks
    useEffect(() => {
        if (!isAdmin) return;

        let ignore = false;

        const loadUsers = async () => {
            try {
                const response = await axiosInstance.get("/api/users");

                if (ignore) return;

                const userList = Array.isArray(response.data)
                    ? response.data
                    : [];

                setUsers(userList);

                if (userList.length > 0) {
                    setTask((prev) => ({
                        ...prev,
                        user: prev.user || currentUser?._id || userList[0]._id
                    }));
                }
            } catch (err) {
                if (!ignore) {
                    console.error("Load Users Error:", err);

                    setError(
                        err.response?.data?.message ||
                        "Failed to load users."
                    );
                }
            } finally {
                if (!ignore) {
                    setLoadingUsers(false);
                }
            }
        };

        loadUsers();

        return () => {
            ignore = true;
        };
    }, [isAdmin, currentUser]);

    // Clean up image preview URL
    useEffect(() => {
        return () => {
            if (previewUrl) {
                URL.revokeObjectURL(previewUrl);
            }
        };
    }, [previewUrl]);

    // Handle normal form changes
    const handleChange = (e) => {
        const { name, value } = e.target;

        setTask((prev) => ({
            ...prev,
            [name]: value
        }));
    };

    // Handle image selection
    const handleFileChange = (e) => {
        const file = e.target.files[0];

        setError("");

        if (!file) {
            setSelectedFile(null);
            setPreviewUrl("");
            return;
        }

        const allowedTypes = [
            "image/jpeg",
            "image/jpg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.type)) {
            setError("Only JPG, JPEG, PNG and WEBP images are allowed!");
            e.target.value = "";
            setSelectedFile(null);
            setPreviewUrl("");
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            setError("Image size must not exceed 5 MB!");
            e.target.value = "";
            setSelectedFile(null);
            setPreviewUrl("");
            return;
        }

        setSelectedFile(file);
        setPreviewUrl(URL.createObjectURL(file));
    };

    // Create task and upload attachment
    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        if (!task.title.trim()) {
            setError("Task title is required");
            return;
        }

        if (!selectedUserId) {
            setError("Please select an assigned user.");
            return;
        }

        try {
            setSubmitting(true);

            // STEP 1: Create task
            const response = await axiosInstance.post("/api/tasks", {
                title: task.title.trim(),
                description: task.description.trim(),
                status: task.status,
                priority: task.priority,
                dueDate: task.dueDate || null,
                user: selectedUserId
            });

            console.log("Created Task:", response.data);

            const createdTask = response.data.task || response.data;

            const taskId = createdTask._id || createdTask.id;

            if (!taskId) {
                throw new Error(
                    "Task was created, but the server did not return a Task ID."
                );
            }

            // STEP 2: Upload attachment if selected
            if (selectedFile) {
                const formData = new FormData();

                formData.append("attachment", selectedFile);

                try {
                    const uploadResponse = await axiosInstance.post(
                        `/api/tasks/${taskId}/attachment`,
                        formData
                    );

                    console.log(
                        "Attachment Uploaded:",
                        uploadResponse.data
                    );

                    alert("Task and attachment created successfully!");
                } catch (uploadError) {
                    console.error("Attachment Upload Error:", uploadError);

                    alert(
                        "Task created successfully, but image upload failed: " +
                        (uploadError.response?.data?.message ||
                            uploadError.message)
                    );

                    navigate("/tasks");
                    return;
                }
            } else {
                alert("Task created successfully!");
            }

            navigate("/tasks");

        } catch (err) {
            console.error("Create Task Error:", err);

            const message =
                err.response?.data?.message ||
                err.message ||
                "Failed to create task";

            setError(message);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="p-8 max-w-2xl mx-auto">

            <h1 className="text-3xl font-bold mb-6">
                Create New Task
            </h1>

            {error && (
                <p className="text-red-600 bg-red-50 border border-red-200 rounded-lg p-3 mb-4">
                    {error}
                </p>
            )}

            {!loadingUsers && displayedUsers.length === 0 && (
                <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-lg p-4 mb-6">
                    No users found in the database.{" "}

                    <Link
                        to="/profile"
                        className="underline font-semibold"
                    >
                        Create a user in Profile
                    </Link>
                </div>
            )}

            <form
                onSubmit={handleSubmit}
                className="bg-white shadow-lg rounded-xl p-6 space-y-4"
            >

                {/* Title */}
                <div>
                    <label className="block font-medium mb-1">
                        Title *
                    </label>

                    <input
                        type="text"
                        name="title"
                        value={task.title}
                        onChange={handleChange}
                        placeholder="Enter task title"
                        required
                        className="w-full border p-3 rounded-lg"
                    />
                </div>

                {/* Description */}
                <div>
                    <label className="block font-medium mb-1">
                        Description
                    </label>

                    <textarea
                        name="description"
                        value={task.description}
                        onChange={handleChange}
                        placeholder="Enter task description"
                        rows={4}
                        className="w-full border p-3 rounded-lg"
                    />
                </div>

                {/* Status and Priority */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                    <div>
                        <label className="block font-medium mb-1">
                            Status
                        </label>

                        <select
                            name="status"
                            value={task.status}
                            onChange={handleChange}
                            className="w-full border p-3 rounded-lg"
                        >
                            <option value="Pending">Pending</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Completed">Completed</option>
                        </select>
                    </div>

                    <div>
                        <label className="block font-medium mb-1">
                            Priority
                        </label>

                        <select
                            name="priority"
                            value={task.priority}
                            onChange={handleChange}
                            className="w-full border p-3 rounded-lg"
                        >
                            <option value="Low">Low</option>
                            <option value="Medium">Medium</option>
                            <option value="High">High</option>
                        </select>
                    </div>

                </div>

                {/* Due Date and Assigned User */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                    <div>
                        <label className="block font-medium mb-1">
                            Due Date
                        </label>

                        <input
                            type="date"
                            name="dueDate"
                            value={task.dueDate}
                            onChange={handleChange}
                            className="w-full border p-3 rounded-lg"
                        />
                    </div>

                    <div>
                        <label className="block font-medium mb-1">
                            Assigned User *
                        </label>

                        <select
                            name="user"
                            value={selectedUserId}
                            onChange={handleChange}
                            required
                            disabled={!isAdmin || loadingUsers || displayedUsers.length === 0}
                            className="w-full border p-3 rounded-lg disabled:bg-gray-100"
                        >
                            {loadingUsers ? (
                                <option value="">Loading users...</option>
                            ) : displayedUsers.length === 0 ? (
                                <option value="">No users available</option>
                            ) : (
                                displayedUsers.map((u) => (
                                    <option key={u._id} value={u._id}>
                                        {u.name} ({u.email})
                                    </option>
                                ))
                            )}
                        </select>
                    </div>

                </div>

                {/* Attachment Upload */}
                <div>
                    <label className="block font-medium mb-2">
                        Task Attachment
                    </label>

                    <input
                        type="file"
                        accept="image/jpeg,image/jpg,image/png,image/webp"
                        onChange={handleFileChange}
                        className="w-full border p-3 rounded-lg"
                    />

                    <p className="text-sm text-gray-500 mt-2">
                        Allowed formats: JPG, JPEG, PNG, WEBP.
                        Maximum size: 5 MB.
                    </p>

                    {/* Image Preview */}
                    {previewUrl && (
                        <div className="mt-4">

                            <p className="font-medium mb-2">
                                Image Preview
                            </p>

                            <img
                                src={previewUrl}
                                alt="Selected attachment preview"
                                className="w-48 h-48 object-cover rounded-lg border"
                            />

                            <p className="text-sm text-gray-600 mt-2">
                                {selectedFile.name}
                            </p>

                            <p className="text-sm text-gray-600">
                                {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                            </p>

                        </div>
                    )}
                </div>

                {/* Buttons */}
                <div className="flex gap-3 pt-2">

                    <button
                        type="submit"
                        disabled={
                            submitting ||
                            loadingUsers ||
                            displayedUsers.length === 0
                        }
                        className="bg-indigo-600 text-white px-6 py-2.5 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                    >
                        {submitting ? "Creating..." : "Create Task"}
                    </button>

                    <button
                        type="button"
                        onClick={() => navigate("/tasks")}
                        className="bg-gray-500 text-white px-6 py-2.5 rounded-lg hover:bg-gray-600"
                    >
                        Cancel
                    </button>

                </div>

            </form>
        </div>
    );
}

export default CreateTask;