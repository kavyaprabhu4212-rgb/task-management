import { createContext, useContext, useEffect, useState } from "react";
import { io } from "socket.io-client";
import { useAuth } from "./AuthContext";

const SocketContext = createContext(null);

const SOCKET_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export function SocketProvider({ children }) {
    const { user } = useAuth();
    const [socket, setSocket] = useState(null);
    const [isConnected, setIsConnected] = useState(false);
    const [connectionError, setConnectionError] = useState("");

    useEffect(() => {
        if (!user) {
            return;
        }

        const socketInstance = io(SOCKET_URL, {
            withCredentials: true,
            transports: ["websocket", "polling"],
            reconnection: true,
            reconnectionAttempts: 10,
            reconnectionDelay: 1000
        });

        const handleConnect = () => {
            setSocket(socketInstance);
            setIsConnected(true);
            setConnectionError("");
        };

        const handleDisconnect = () => {
            setIsConnected(false);
        };

        const handleConnectError = (err) => {
            setIsConnected(false);
            setConnectionError(err?.message || "Socket connection failed");
        };

        socketInstance.on("connect", handleConnect);
        socketInstance.on("disconnect", handleDisconnect);
        socketInstance.on("connect_error", handleConnectError);

        return () => {
            socketInstance.off("connect", handleConnect);
            socketInstance.off("disconnect", handleDisconnect);
            socketInstance.off("connect_error", handleConnectError);
            socketInstance.disconnect();
        };
    }, [user]);

    return (
        <SocketContext.Provider
            value={{
                socket,
                isConnected,
                connectionError
            }}
        >
            {children}
        </SocketContext.Provider>
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSocket() {
    const context = useContext(SocketContext);
    if (!context) {
        throw new Error("useSocket must be used within a SocketProvider");
    }
    return context;
}
