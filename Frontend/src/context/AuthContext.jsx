import { createContext, useCallback, useContext, useEffect, useState } from "react";
import axiosInstance from "../api/axiosInstance";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    const refreshUser = useCallback(async () => {
        try {
            const response = await axiosInstance.get("/api/auth/me");
            setUser(response.data?.user || null);
            return response.data?.user || null;
        } catch {
            setUser(null);
            return null;
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let ignore = false;

        const restoreSession = async () => {
            try {
                const response = await axiosInstance.get("/api/auth/me");
                if (!ignore) {
                    setUser(response.data?.user || null);
                }
            } catch {
                if (!ignore) {
                    setUser(null);
                }
            } finally {
                if (!ignore) {
                    setLoading(false);
                }
            }
        };

        restoreSession();

        return () => {
            ignore = true;
        };
    }, []);

    const login = async (credentials) => {
        const response = await axiosInstance.post("/api/auth/login", credentials);
        const loggedInUser = response.data?.user || null;
        setUser(loggedInUser);
        return loggedInUser;
    };

    const register = async (payload) => {
        const response = await axiosInstance.post("/api/auth/register", {
            name: payload.name,
            email: payload.email,
            password: payload.password
        });
        const registeredUser = response.data?.user || null;
        setUser(registeredUser);
        return registeredUser;
    };

    const logout = async () => {
        try {
            await axiosInstance.post("/api/auth/logout");
        } finally {
            setUser(null);
        }
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                loading,
                login,
                register,
                logout,
                refreshUser
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error("useAuth must be used within an AuthProvider");
    }
    return context;
}
