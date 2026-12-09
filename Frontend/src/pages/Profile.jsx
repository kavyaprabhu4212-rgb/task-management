import { useEffect, useState } from "react";
import axiosInstance from "../api/axiosInstance";
import { useAuth } from "../context/AuthContext";

function Profile() {
    const { user: currentUser } = useAuth();
    const isAdmin = currentUser?.role === "admin";

    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(isAdmin);
    const [error, setError] = useState("");

    const [formData, setFormData] = useState({
        name: "",
        email: "",
        password: ""
    });
    const [submitting, setSubmitting] = useState(false);

    const [editingUser, setEditingUser] = useState(null);

    const fetchUsers = async () => {
        if (!isAdmin) return;
        try {
            setLoading(true);
            setError("");
            const response = await axiosInstance.get("/api/users");
            setUsers(Array.isArray(response.data) ? response.data : []);
        } catch (err) {
            console.error("Fetch Users Error:", err);
            setError(
                err.response?.data?.message || "Failed to fetch users"
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!isAdmin) return;

        let ignore = false;

        const loadUsers = async () => {
            try {
                const response = await axiosInstance.get("/api/users");
                if (!ignore) {
                    setUsers(Array.isArray(response.data) ? response.data : []);
                    setError("");
                }
            } catch (err) {
                if (!ignore) {
                    console.error("Fetch Users Error:", err);
                    setError(
                        err.response?.data?.message || "Failed to fetch users"
                    );
                }
            } finally {
                if (!ignore) {
                    setLoading(false);
                }
            }
        };

        loadUsers();

        return () => {
            ignore = true;
        };
    }, [isAdmin]);

    const handleCreateChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleCreateUser = async (e) => {
        e.preventDefault();
        setError("");

        const trimmedName = formData.name.trim();
        const trimmedEmail = formData.email.trim().toLowerCase();

        if (trimmedName.length < 2) {
            setError("Name must contain at least 2 characters");
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
            setError("Enter a valid email address");
            return;
        }
        if (formData.password.length < 6) {
            setError("Password must contain at least 6 characters");
            return;
        }

        try {
            setSubmitting(true);
            await axiosInstance.post("/api/users", {
                name: trimmedName,
                email: trimmedEmail,
                password: formData.password
            });

            setFormData({ name: "", email: "", password: "" });
            alert("User created successfully!");
            await fetchUsers();
        } catch (err) {
            console.error("Create User Error:", err);
            const message =
                err.response?.data?.message || "Failed to create user";
            setError(message);
            alert(message);
        } finally {
            setSubmitting(false);
        }
    };

    const handleEditClick = (user) => {
        setEditingUser({
            _id: user._id,
            name: user.name || "",
            email: user.email || "",
            password: ""
        });
    };

    const handleEditChange = (e) => {
        const { name, value } = e.target;
        setEditingUser((prev) => ({ ...prev, [name]: value }));
    };

    const handleUpdateUser = async (e) => {
        e.preventDefault();
        setError("");

        const trimmedName = editingUser.name.trim();
        const trimmedEmail = editingUser.email.trim().toLowerCase();

        if (trimmedName.length < 2) {
            setError("Name must contain at least 2 characters");
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
            setError("Enter a valid email address");
            return;
        }
        if (editingUser.password && editingUser.password.length < 6) {
            setError("New password must contain at least 6 characters");
            return;
        }

        const payload = {
            name: trimmedName,
            email: trimmedEmail
        };
        if (editingUser.password) {
            payload.password = editingUser.password;
        }

        try {
            await axiosInstance.put(`/api/users/${editingUser._id}`, payload);
            setEditingUser(null);
            alert("User updated successfully!");
            await fetchUsers();
        } catch (err) {
            console.error("Update User Error:", err);
            const message =
                err.response?.data?.message || "Failed to update user";
            setError(message);
            alert(message);
        }
    };

    const handleDeleteUser = async (id) => {
        const confirmDelete = window.confirm(
            "Are you sure you want to delete this user and their tasks?"
        );
        if (!confirmDelete) return;

        try {
            await axiosInstance.delete(`/api/users/${id}`);
            setUsers((prev) => prev.filter((u) => u._id !== id));
            alert("User deleted successfully!");
        } catch (err) {
            console.error("Delete User Error:", err);
            alert(err.response?.data?.message || "Delete failed");
        }
    };

    const primaryUser = currentUser || users[0];

    return (
        <div className="page-container">
            <h1>My Profile</h1>

            <div className="profile-card mb-8">
                <div className="large-avatar">
                    {primaryUser?.name ? primaryUser.name.charAt(0).toUpperCase() : "U"}
                </div>

                <h2>{primaryUser?.name || "User"}</h2>

                <p>Task Management {primaryUser?.role === "admin" ? "Administrator" : "Member"}</p>

                <p>Email: {primaryUser?.email || ""}</p>

                <p>Role: {primaryUser?.role || "member"}</p>
            </div>

            {isAdmin && (
            <div className="mt-8">
                <h2 className="text-2xl font-bold mb-4">Manage Users</h2>

                {error && (
                    <p className="text-red-600 bg-red-50 border border-red-200 rounded-lg p-3 mb-4">
                        {error}
                    </p>
                )}

                {/* CREATE USER FORM */}
                <form
                    onSubmit={handleCreateUser}
                    className="bg-white shadow-md rounded-xl p-6 mb-8 space-y-4 max-w-xl"
                >
                    <h3 className="text-lg font-semibold">Add New User</h3>

                    <input
                        type="text"
                        name="name"
                        value={formData.name}
                        onChange={handleCreateChange}
                        placeholder="Full Name"
                        required
                        className="w-full border p-3 rounded-lg"
                    />

                    <input
                        type="email"
                        name="email"
                        value={formData.email}
                        onChange={handleCreateChange}
                        placeholder="Email Address"
                        required
                        className="w-full border p-3 rounded-lg"
                    />

                    <input
                        type="password"
                        name="password"
                        value={formData.password}
                        onChange={handleCreateChange}
                        placeholder="Password (min 6 characters)"
                        required
                        className="w-full border p-3 rounded-lg"
                    />

                    <button
                        type="submit"
                        disabled={submitting}
                        className="bg-indigo-600 text-white px-5 py-2.5 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                    >
                        {submitting ? "Creating..." : "Create User"}
                    </button>
                </form>

                {/* EDIT USER FORM */}
                {editingUser && (
                    <form
                        onSubmit={handleUpdateUser}
                        className="bg-white shadow-lg rounded-xl p-6 mb-8 space-y-4 max-w-xl border border-blue-200"
                    >
                        <h3 className="text-lg font-semibold">Edit User</h3>

                        <input
                            type="text"
                            name="name"
                            value={editingUser.name}
                            onChange={handleEditChange}
                            placeholder="Full Name"
                            required
                            className="w-full border p-3 rounded-lg"
                        />

                        <input
                            type="email"
                            name="email"
                            value={editingUser.email}
                            onChange={handleEditChange}
                            placeholder="Email Address"
                            required
                            className="w-full border p-3 rounded-lg"
                        />

                        <input
                            type="password"
                            name="password"
                            value={editingUser.password}
                            onChange={handleEditChange}
                            placeholder="New Password (leave blank to keep current)"
                            className="w-full border p-3 rounded-lg"
                        />

                        <div className="flex gap-3">
                            <button
                                type="submit"
                                className="bg-green-600 text-white px-5 py-2 rounded-lg"
                            >
                                Save User
                            </button>
                            <button
                                type="button"
                                onClick={() => setEditingUser(null)}
                                className="bg-gray-500 text-white px-5 py-2 rounded-lg"
                            >
                                Cancel
                            </button>
                        </div>
                    </form>
                )}

                {/* USERS LIST */}
                {loading ? (
                    <p>Loading users...</p>
                ) : users.length === 0 ? (
                    <p className="text-gray-500">No users found. Create one above.</p>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                        {users.map((user) => (
                            <div
                                key={user._id}
                                className="bg-white shadow-md border rounded-xl p-5"
                            >
                                <h3 className="text-lg font-bold mb-1">{user.name}</h3>
                                <p className="text-gray-600 mb-1">{user.email}</p>
                                <p className="text-sm text-gray-500 mb-4">
                                    Role: {user.role}
                                </p>

                                <div className="flex gap-3">
                                    <button
                                        onClick={() => handleEditClick(user)}
                                        className="bg-blue-600 text-white px-4 py-1.5 rounded-lg hover:bg-blue-700"
                                    >
                                        Edit
                                    </button>
                                    <button
                                        onClick={() => handleDeleteUser(user._id)}
                                        className="bg-red-600 text-white px-4 py-1.5 rounded-lg hover:bg-red-700"
                                    >
                                        Delete
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
            )}
        </div>
    );
}

export default Profile;
