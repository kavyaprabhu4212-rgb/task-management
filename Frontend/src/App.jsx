import { useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import { useAuth } from "./context/AuthContext";
import ErrorBoundary from "./components/ErrorBoundary";
import Navbar from "./components/layout/Navbar";
import Sidebar from "./components/layout/Sidebar";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import AdminRoute from "./components/auth/AdminRoute";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import MemberDashboard from "./pages/MemberDashboard";
import AdminDashboard from "./pages/AdminDashboard";
import Tasks from "./pages/Tasks";
import CreateTask from "./pages/CreateTask";
import Calendar from "./pages/Calendar";
import Profile from "./pages/Profile";
import Workspace from "./pages/Workspace";

function AuthenticatedLayout({ children }) {
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);

    return (
        <>
            <Navbar toggleSidebar={() => setIsSidebarOpen((prev) => !prev)} />
            <div className="main-layout">
                <Sidebar
                    isOpen={isSidebarOpen}
                    closeSidebar={() => setIsSidebarOpen(false)}
                />
                <main className="main-content">{children}</main>
            </div>
        </>
    );
}

function PublicOnlyRoute({ children }) {
    const { user, loading } = useAuth();

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <p className="text-lg font-medium text-gray-600">Loading...</p>
            </div>
        );
    }

    if (user) {
        return (
            <Navigate
                to={user.role === "admin" ? "/admin-dashboard" : "/member-dashboard"}
                replace
            />
        );
    }

    return children;
}

function App() {
    return (
        <ErrorBoundary>
            <Routes>
                <Route
                    path="/login"
                    element={
                        <PublicOnlyRoute>
                            <Login />
                        </PublicOnlyRoute>
                    }
                />

                <Route
                    path="/register"
                    element={
                        <PublicOnlyRoute>
                            <Register />
                        </PublicOnlyRoute>
                    }
                />

                <Route
                    path="/"
                    element={
                        <ProtectedRoute>
                            <AuthenticatedLayout>
                                <Dashboard />
                            </AuthenticatedLayout>
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/dashboard"
                    element={
                        <ProtectedRoute>
                            <AuthenticatedLayout>
                                <Dashboard />
                            </AuthenticatedLayout>
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/member-dashboard"
                    element={
                        <ProtectedRoute>
                            <AuthenticatedLayout>
                                <MemberDashboard />
                            </AuthenticatedLayout>
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/admin-dashboard"
                    element={
                        <AdminRoute>
                            <AuthenticatedLayout>
                                <AdminDashboard />
                            </AuthenticatedLayout>
                        </AdminRoute>
                    }
                />

                <Route
                    path="/tasks"
                    element={
                        <ProtectedRoute>
                            <AuthenticatedLayout>
                                <Tasks />
                            </AuthenticatedLayout>
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/create-task"
                    element={
                        <ProtectedRoute>
                            <AuthenticatedLayout>
                                <CreateTask />
                            </AuthenticatedLayout>
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/workspace"
                    element={
                        <ProtectedRoute>
                            <AuthenticatedLayout>
                                <Workspace />
                            </AuthenticatedLayout>
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/calendar"
                    element={
                        <ProtectedRoute>
                            <AuthenticatedLayout>
                                <Calendar />
                            </AuthenticatedLayout>
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/profile"
                    element={
                        <ProtectedRoute>
                            <AuthenticatedLayout>
                                <Profile />
                            </AuthenticatedLayout>
                        </ProtectedRoute>
                    }
                />
            </Routes>
        </ErrorBoundary>
    );
}

export default App;
