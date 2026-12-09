import { useEffect, useRef, useState } from "react";
import axiosInstance from "../api/axiosInstance";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";

function WorkspaceChat({ workspaceId, workspaceName }) {
    const { user } = useAuth();
    const { socket, isConnected } = useSocket();

    const [messages, setMessages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [input, setInput] = useState("");
    const [error, setError] = useState("");
    const [typingUsers, setTypingUsers] = useState({});

    const messagesEndRef = useRef(null);
    const typingTimeoutRef = useRef(null);

    useEffect(() => {
        if (!workspaceId) return;

        let ignore = false;

        const fetchMessages = async () => {
            try {
                setLoading(true);
                setError("");
                const response = await axiosInstance.get(
                    `/api/chat/${workspaceId}/messages`
                );
                if (!ignore) {
                    setMessages(response.data?.messages || []);
                }
            } catch (err) {
                if (!ignore) {
                    setError(
                        err.response?.data?.message ||
                        "Failed to load chat history."
                    );
                }
            } finally {
                if (!ignore) {
                    setLoading(false);
                }
            }
        };

        fetchMessages();

        return () => {
            ignore = true;
        };
    }, [workspaceId]);

    useEffect(() => {
        if (!socket || !workspaceId) return;

        const joinRoom = () => {
            socket.emit("workspace:join", { workspaceId }, (ack) => {
                if (ack && !ack.success && ack.message) {
                    setError(ack.message);
                }
            });
        };

        if (socket.connected) {
            joinRoom();
        }

        const handleMessage = (newMsg) => {
            if (!newMsg?._id) return;
            if (String(newMsg.workspace) !== String(workspaceId)) return;

            setMessages((prev) => {
                if (prev.some((m) => m._id === newMsg._id)) return prev;
                return [...prev, newMsg];
            });
        };

        const handleTyping = ({ workspaceId: roomWsId, user: typingUser }) => {
            if (String(roomWsId) !== String(workspaceId) || !typingUser?._id) return;
            if (String(typingUser._id) === String(user?._id)) return;
            setTypingUsers((prev) => ({
                ...prev,
                [typingUser._id]: typingUser.name
            }));
        };

        const handleStopTyping = ({ workspaceId: roomWsId, user: typingUser }) => {
            if (String(roomWsId) !== String(workspaceId) || !typingUser?._id) return;
            setTypingUsers((prev) => {
                const updated = { ...prev };
                delete updated[typingUser._id];
                return updated;
            });
        };

        const handleChatError = (payload) => {
            if (payload?.message) {
                setError(payload.message);
            }
        };

        socket.on("connect", joinRoom);
        socket.on("chat:message", handleMessage);
        socket.on("chat:typing", handleTyping);
        socket.on("chat:stop-typing", handleStopTyping);
        socket.on("chat:error", handleChatError);

        return () => {
            socket.emit("workspace:leave", { workspaceId });
            socket.off("connect", joinRoom);
            socket.off("chat:message", handleMessage);
            socket.off("chat:typing", handleTyping);
            socket.off("chat:stop-typing", handleStopTyping);
            socket.off("chat:error", handleChatError);
        };
    }, [socket, workspaceId, user?._id]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    const handleInputChange = (e) => {
        const value = e.target.value;
        setInput(value);

        if (!socket || !workspaceId || !isConnected) return;

        socket.emit("chat:typing", { workspaceId });
        if (typingTimeoutRef.current) {
            clearTimeout(typingTimeoutRef.current);
        }
        typingTimeoutRef.current = setTimeout(() => {
            socket.emit("chat:stop-typing", { workspaceId });
        }, 1500);
    };

    const handleSend = (e) => {
        e.preventDefault();
        setError("");

        const trimmed = input.trim();
        if (!trimmed) {
            setError("Please enter a message before sending.");
            return;
        }
        if (trimmed.length > 1000) {
            setError("Message cannot exceed 1000 characters.");
            return;
        }
        if (!socket || !isConnected) {
            setError("Socket is disconnected. Please wait to reconnect.");
            return;
        }

        if (typingTimeoutRef.current) {
            clearTimeout(typingTimeoutRef.current);
        }
        socket.emit("chat:stop-typing", { workspaceId });

        socket.emit("chat:send", { workspaceId, message: trimmed }, (ack) => {
            if (ack?.success) {
                setInput("");
            } else if (ack?.message) {
                setError(ack.message);
            }
        });
    };

    const typingNames = Object.values(typingUsers);

    return (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col h-[560px]">
            <div className="p-4 border-b border-gray-100 flex items-center justify-between">
                <div>
                    <h2 className="text-lg font-bold text-gray-800">
                        Workspace Chat
                    </h2>
                    <p className="text-xs text-gray-500">
                        {workspaceName || "Team Channel"} • Use @name to mention members
                    </p>
                </div>

                <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${
                        isConnected
                            ? "bg-green-100 text-green-700"
                            : "bg-red-100 text-red-700"
                    }`}
                >
                    <span
                        className={`w-2 h-2 rounded-full ${
                            isConnected ? "bg-green-500" : "bg-red-500"
                        }`}
                    />
                    {isConnected ? "Connected" : "Offline"}
                </span>
            </div>

            {error && (
                <div className="mx-4 mt-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg p-2.5">
                    {error}
                </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50/50">
                {loading ? (
                    <p className="text-sm text-gray-500 text-center py-8">
                        Loading messages...
                    </p>
                ) : messages.length === 0 ? (
                    <div className="text-center py-12 text-gray-500 text-sm">
                        No messages yet. Say hello to your workspace!
                    </div>
                ) : (
                    messages.map((msg) => {
                        const isMine =
                            String(msg.sender?._id || msg.sender) === String(user?._id);

                        return (
                            <div
                                key={msg._id}
                                className={`flex flex-col ${
                                    isMine ? "items-end" : "items-start"
                                }`}
                            >
                                <span className="text-[11px] text-gray-500 mb-1 px-1">
                                    {isMine ? "You" : msg.sender?.name || "Member"} •{" "}
                                    {new Date(msg.createdAt).toLocaleTimeString([], {
                                        hour: "2-digit",
                                        minute: "2-digit"
                                    })}
                                </span>

                                <div
                                    className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-sm break-words ${
                                        isMine
                                            ? "bg-indigo-600 text-white rounded-br-sm"
                                            : "bg-white border border-gray-200 text-gray-800 rounded-bl-sm"
                                    }`}
                                >
                                    {msg.message}
                                </div>
                            </div>
                        );
                    })
                )}
                <div ref={messagesEndRef} />
            </div>

            {typingNames.length > 0 && (
                <div className="px-4 py-1 text-xs text-gray-500 italic bg-gray-50">
                    {typingNames.join(", ")}{" "}
                    {typingNames.length === 1 ? "is" : "are"} typing...
                </div>
            )}

            <form
                onSubmit={handleSend}
                className="p-3 border-t border-gray-100 flex gap-2 bg-white rounded-b-xl"
            >
                <input
                    type="text"
                    value={input}
                    onChange={handleInputChange}
                    maxLength={1000}
                    placeholder="Type a message (max 1000 chars)..."
                    className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />

                <button
                    type="submit"
                    disabled={!isConnected || !input.trim()}
                    className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
                >
                    Send
                </button>
            </form>
        </div>
    );
}

export default WorkspaceChat;
