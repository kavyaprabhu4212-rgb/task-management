import { useCallback, useEffect, useState } from "react";
import axiosInstance from "../api/axiosInstance";
import { useSocket } from "../context/SocketContext";

function formatRelativeTime(dateInput) {
    if (!dateInput) return "";
    const diffSeconds = Math.floor((Date.now() - new Date(dateInput).getTime()) / 1000);
    if (diffSeconds < 10) return "just now";
    if (diffSeconds < 60) return `${diffSeconds}s ago`;
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
}

function ActivityFeed({ workspaceId }) {
    const { socket, isConnected } = useSocket();

    const [activities, setActivities] = useState([]);
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState("");

    const fetchActivities = useCallback(async (pageToLoad, append = false) => {
        try {
            if (append) {
                setLoadingMore(true);
            } else {
                setLoading(true);
            }
            setError("");

            const params = { page: pageToLoad, limit: 10 };
            if (workspaceId) {
                params.workspaceId = workspaceId;
            }

            const response = await axiosInstance.get("/api/activities", { params });
            const list = response.data?.activities || [];

            setActivities((prev) => {
                if (!append) return list;
                const seen = new Set(prev.map((a) => a._id));
                return [...prev, ...list.filter((a) => !seen.has(a._id))];
            });
            setHasMore(Boolean(response.data?.hasMore));
            setPage(pageToLoad);
        } catch (err) {
            setError(
                err.response?.data?.message || "Failed to load activity feed."
            );
        } finally {
            setLoading(false);
            setLoadingMore(false);
        }
    }, [workspaceId]);

    useEffect(() => {
        let ignore = false;

        const loadInitialActivities = async () => {
            try {
                const params = { page: 1, limit: 10 };
                if (workspaceId) {
                    params.workspaceId = workspaceId;
                }

                const response = await axiosInstance.get("/api/activities", { params });
                if (ignore) return;

                setActivities(response.data?.activities || []);
                setHasMore(Boolean(response.data?.hasMore));
                setPage(1);
                setError("");
            } catch (err) {
                if (!ignore) {
                    setError(
                        err.response?.data?.message || "Failed to load activity feed."
                    );
                }
            } finally {
                if (!ignore) {
                    setLoading(false);
                }
            }
        };

        loadInitialActivities();

        return () => {
            ignore = true;
        };
    }, [workspaceId]);

    useEffect(() => {
        if (!socket) return;

        const handleNewActivity = (newActivity) => {
            if (!newActivity?._id) return;
            if (
                workspaceId &&
                newActivity.workspace &&
                String(newActivity.workspace) !== String(workspaceId)
            ) {
                return;
            }

            setActivities((prev) => {
                if (prev.some((a) => a._id === newActivity._id)) {
                    return prev;
                }
                return [newActivity, ...prev];
            });
        };

        socket.on("activity:new", handleNewActivity);
        return () => {
            socket.off("activity:new", handleNewActivity);
        };
    }, [socket, workspaceId]);

    return (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col h-[560px]">
            <div className="p-4 border-b border-gray-100 flex items-center justify-between">
                <div>
                    <h2 className="text-lg font-bold text-gray-800">
                        Live Activity Feed
                    </h2>
                    <p className="text-xs text-gray-500">
                        Real-time workspace and task updates
                    </p>
                </div>

                <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${
                        isConnected
                            ? "bg-green-100 text-green-700"
                            : "bg-amber-100 text-amber-700"
                    }`}
                >
                    <span
                        className={`w-2 h-2 rounded-full ${
                            isConnected ? "bg-green-500" : "bg-amber-500"
                        }`}
                    />
                    {isConnected ? "Live" : "Reconnecting"}
                </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {loading ? (
                    <p className="text-sm text-gray-500 text-center py-8">
                        Loading activities...
                    </p>
                ) : error ? (
                    <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3">
                        {error}
                    </div>
                ) : activities.length === 0 ? (
                    <div className="text-center py-12 text-gray-500 text-sm">
                        No activities yet. Create a task or send a message to see live updates!
                    </div>
                ) : (
                    activities.map((activity) => (
                        <div
                            key={activity._id}
                            className="border border-gray-100 rounded-lg p-3 hover:bg-gray-50 transition"
                        >
                            <div className="flex items-center justify-between gap-2 mb-1">
                                <span className="font-semibold text-sm text-gray-800">
                                    {activity.user?.name || "Unknown User"}
                                </span>
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                                    {activity.type || activity.action}
                                </span>
                            </div>

                            <p className="text-sm text-gray-600">
                                {activity.description}
                            </p>

                            {activity.metadata?.taskTitle && (
                                <p className="text-xs text-indigo-600 font-medium mt-1">
                                    Task: {activity.metadata.taskTitle}
                                </p>
                            )}

                            <p className="text-xs text-gray-400 mt-1.5">
                                {formatRelativeTime(activity.createdAt)}
                            </p>
                        </div>
                    ))
                )}

                {hasMore && !loading && (
                    <button
                        type="button"
                        onClick={() => fetchActivities(page + 1, true)}
                        disabled={loadingMore}
                        className="w-full py-2 text-xs font-semibold text-indigo-600 border border-indigo-200 rounded-lg hover:bg-indigo-50 disabled:opacity-50"
                    >
                        {loadingMore ? "Loading..." : "Load More"}
                    </button>
                )}
            </div>
        </div>
    );
}

export default ActivityFeed;
