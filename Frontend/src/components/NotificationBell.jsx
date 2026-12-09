import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";
import axiosInstance from "../api/axiosInstance";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";

function formatNotificationTime(dateInput) {
    if (!dateInput) return "";
    const diffMin = Math.floor((Date.now() - new Date(dateInput).getTime()) / 60000);
    if (diffMin < 1) return "just now";
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return new Date(dateInput).toLocaleDateString();
}

function NotificationBell() {
    const { user } = useAuth();
    const { socket } = useSocket();
    const navigate = useNavigate();

    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);

    const dropdownRef = useRef(null);

    useEffect(() => {
        if (!user) return;

        let ignore = false;

        const loadNotifications = async () => {
            try {
                setLoading(true);
                const [listRes, countRes] = await Promise.all([
                    axiosInstance.get("/api/notifications"),
                    axiosInstance.get("/api/notifications/unread-count")
                ]);
                if (ignore) return;

                setNotifications(listRes.data?.notifications || []);
                setUnreadCount(countRes.data?.unreadCount ?? 0);
            } catch {
                // Keep quiet if user logs out mid-request
            } finally {
                if (!ignore) setLoading(false);
            }
        };

        loadNotifications();

        return () => {
            ignore = true;
        };
    }, [user]);

    useEffect(() => {
        if (!socket) return;

        const handleNewNotification = (notification) => {
            if (!notification?._id) return;
            setNotifications((prev) => {
                if (prev.some((n) => n._id === notification._id)) {
                    return prev;
                }
                return [notification, ...prev];
            });
            setUnreadCount((prev) => prev + 1);
        };

        socket.on("notification:new", handleNewNotification);
        return () => {
            socket.off("notification:new", handleNewNotification);
        };
    }, [socket]);

    useEffect(() => {
        const handleOutsideClick = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        document.addEventListener("mousedown", handleOutsideClick);
        return () => document.removeEventListener("mousedown", handleOutsideClick);
    }, []);

    const handleMarkRead = async (notification) => {
        if (!notification.isRead) {
            try {
                await axiosInstance.patch(`/api/notifications/${notification._id}/read`);
                setNotifications((prev) =>
                    prev.map((n) =>
                        n._id === notification._id ? { ...n, isRead: true } : n
                    )
                );
                setUnreadCount((prev) => Math.max(0, prev - 1));
            } catch {
                // Ignore transient error
            }
        }
    };

    const handleNotificationClick = async (notification) => {
        await handleMarkRead(notification);
        setOpen(false);
        if (notification.relatedTask) {
            navigate("/tasks");
        } else if (notification.workspace) {
            navigate("/workspace");
        }
    };

    const handleMarkAllRead = async () => {
        try {
            await axiosInstance.patch("/api/notifications/read-all");
            setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
            setUnreadCount(0);
        } catch {
            // Ignore transient error
        }
    };

    return (
        <div className="relative" ref={dropdownRef}>
            <button
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                aria-label="Notifications"
                className="relative p-2 rounded-lg hover:bg-gray-100 text-gray-700 transition"
            >
                <Bell size={20} />
                {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                        {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                )}
            </button>

            {open && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-gray-200 rounded-xl shadow-xl z-50 overflow-hidden">
                    <div className="p-3 border-b border-gray-100 flex items-center justify-between">
                        <span className="font-bold text-sm text-gray-800">
                            Notifications ({unreadCount} unread)
                        </span>
                        {unreadCount > 0 && (
                            <button
                                type="button"
                                onClick={handleMarkAllRead}
                                className="text-xs font-semibold text-indigo-600 hover:underline"
                            >
                                Mark all as read
                            </button>
                        )}
                    </div>

                    <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
                        {loading ? (
                            <p className="text-xs text-gray-500 p-4 text-center">
                                Loading notifications...
                            </p>
                        ) : notifications.length === 0 ? (
                            <p className="text-xs text-gray-500 p-6 text-center">
                                No notifications yet.
                            </p>
                        ) : (
                            notifications.map((n) => (
                                <div
                                    key={n._id}
                                    onClick={() => handleNotificationClick(n)}
                                    className={`p-3 cursor-pointer hover:bg-gray-50 transition ${
                                        n.isRead ? "bg-white" : "bg-indigo-50/50"
                                    }`}
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <p className="text-xs text-gray-800 font-medium">
                                            {n.message}
                                        </p>
                                        {!n.isRead && (
                                            <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0 mt-1" />
                                        )}
                                    </div>
                                    <div className="flex items-center justify-between mt-1.5">
                                        <span className="text-[11px] text-gray-400">
                                            {formatNotificationTime(n.createdAt)}
                                        </span>
                                        {!n.isRead && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleMarkRead(n);
                                                }}
                                                className="text-[11px] text-indigo-600 hover:underline"
                                            >
                                                Mark as read
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

export default NotificationBell;
