import { useEffect, useState } from "react";
import axiosInstance from "../api/axiosInstance";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";
import ActivityFeed from "../components/ActivityFeed";
import WorkspaceChat from "../components/WorkspaceChat";
import NotificationBell from "../components/NotificationBell";

function Workspace() {
    const { user } = useAuth();
    const { isConnected } = useSocket();

    const [workspaces, setWorkspaces] = useState([]);
    const [activeWorkspaceId, setActiveWorkspaceId] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [newWorkspaceName, setNewWorkspaceName] = useState("");
    const [inviteEmail, setInviteEmail] = useState("");
    const [actionMessage, setActionMessage] = useState("");

    const fetchWorkspaces = async () => {
        try {
            setLoading(true);
            setError("");
            const response = await axiosInstance.get("/api/workspaces");
            const list = response.data?.workspaces || [];
            setWorkspaces(list);
            if (list.length > 0) {
                setActiveWorkspaceId((prev) =>
                    list.some((w) => w._id === prev) ? prev : list[0]._id
                );
            }
        } catch (err) {
            setError(
                err.response?.data?.message || "Failed to load workspaces."
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        let ignore = false;

        const loadInitialWorkspaces = async () => {
            try {
                const response = await axiosInstance.get("/api/workspaces");
                if (ignore) return;

                const list = response.data?.workspaces || [];
                setWorkspaces(list);
                if (list.length > 0) {
                    setActiveWorkspaceId((prev) =>
                        list.some((w) => w._id === prev) ? prev : list[0]._id
                    );
                }
                setError("");
            } catch (err) {
                if (!ignore) {
                    setError(
                        err.response?.data?.message || "Failed to load workspaces."
                    );
                }
            } finally {
                if (!ignore) {
                    setLoading(false);
                }
            }
        };

        loadInitialWorkspaces();

        return () => {
            ignore = true;
        };
    }, []);

    const activeWorkspace = workspaces.find((w) => w._id === activeWorkspaceId);
    const canManageWorkspace =
        activeWorkspace &&
        (user?.role === "admin" ||
            String(activeWorkspace.owner?._id || activeWorkspace.owner) ===
                String(user?._id));

    const handleCreateWorkspace = async (e) => {
        e.preventDefault();
        setError("");
        setActionMessage("");

        if (newWorkspaceName.trim().length < 2) {
            setError("Workspace name must be at least 2 characters.");
            return;
        }

        try {
            const response = await axiosInstance.post("/api/workspaces", {
                name: newWorkspaceName.trim()
            });
            const created = response.data?.workspace;
            setNewWorkspaceName("");
            await fetchWorkspaces();
            if (created?._id) {
                setActiveWorkspaceId(created._id);
            }
            setActionMessage(`Created workspace "${created?.name}"`);
        } catch (err) {
            setError(err.response?.data?.message || "Failed to create workspace.");
        }
    };

    const handleInviteMember = async (e) => {
        e.preventDefault();
        setError("");
        setActionMessage("");

        if (!inviteEmail.trim() || !activeWorkspace) return;

        try {
            const response = await axiosInstance.post(
                `/api/workspaces/${activeWorkspace._id}/members`,
                { email: inviteEmail.trim().toLowerCase() }
            );
            setInviteEmail("");
            const updated = response.data?.workspace;
            if (updated) {
                setWorkspaces((prev) =>
                    prev.map((w) => (w._id === updated._id ? updated : w))
                );
            }
            setActionMessage("Member added to workspace.");
        } catch (err) {
            setError(err.response?.data?.message || "Failed to invite member.");
        }
    };

    if (loading) {
        return (
            <div className="p-8 text-center text-gray-600">
                Loading workspace...
            </div>
        );
    }

    return (
        <div className="page-container space-y-6">
            {/* Top Workspace Header */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4">
                    <div>
                        <h1 className="!text-2xl !mb-0 font-bold text-gray-800">
                            {activeWorkspace?.name || "Workspace"}
                        </h1>
                        <p className="!mb-0 text-xs text-gray-500">
                            {activeWorkspace?.description || "Collaborative task & chat space"}
                        </p>
                    </div>

                    {workspaces.length > 1 && (
                        <select
                            value={activeWorkspaceId}
                            onChange={(e) => setActiveWorkspaceId(e.target.value)}
                            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm"
                        >
                            {workspaces.map((w) => (
                                <option key={w._id} value={w._id}>
                                    {w.name}
                                </option>
                            ))}
                        </select>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-2 text-xs text-gray-600 bg-gray-100 px-3 py-1.5 rounded-full">
                        <span className="font-semibold">
                            Members ({activeWorkspace?.members?.length || 0}):
                        </span>
                        <span className="truncate max-w-[220px]">
                            {(activeWorkspace?.members || [])
                                .map((m) => m.name)
                                .join(", ") || "None"}
                        </span>
                    </div>

                    <span
                        className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                            isConnected
                                ? "bg-green-100 text-green-700"
                                : "bg-amber-100 text-amber-700"
                        }`}
                    >
                        {isConnected ? "Socket Online" : "Socket Offline"}
                    </span>

                    <NotificationBell />
                </div>
            </div>

            {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3">
                    {error}
                </div>
            )}

            {actionMessage && (
                <div className="bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg p-3">
                    {actionMessage}
                </div>
            )}

            {/* Main 2-Column Layout: Activity Feed | Workspace Chat */}
            {activeWorkspace ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <ActivityFeed workspaceId={activeWorkspace._id} />
                    <WorkspaceChat
                        workspaceId={activeWorkspace._id}
                        workspaceName={activeWorkspace.name}
                    />
                </div>
            ) : (
                <div className="bg-white rounded-xl p-8 text-center text-gray-500">
                    No workspace available. Create one below to get started.
                </div>
            )}

            {/* Workspace Controls (Create Workspace & Add Member) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <form
                    onSubmit={handleCreateWorkspace}
                    className="bg-white rounded-xl border border-gray-200 p-4 flex gap-2"
                >
                    <input
                        type="text"
                        value={newWorkspaceName}
                        onChange={(e) => setNewWorkspaceName(e.target.value)}
                        placeholder="New private workspace name"
                        className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm"
                    />
                    <button
                        type="submit"
                        className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700"
                    >
                        Create
                    </button>
                </form>

                {canManageWorkspace && (
                    <form
                        onSubmit={handleInviteMember}
                        className="bg-white rounded-xl border border-gray-200 p-4 flex gap-2"
                    >
                        <input
                            type="email"
                            value={inviteEmail}
                            onChange={(e) => setInviteEmail(e.target.value)}
                            placeholder="Add member by email"
                            className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm"
                        />
                        <button
                            type="submit"
                            className="bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700"
                        >
                            Add Member
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
}

export default Workspace;
