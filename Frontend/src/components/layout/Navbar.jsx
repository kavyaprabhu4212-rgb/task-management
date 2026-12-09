import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import NotificationBell from "../NotificationBell";

function Navbar({ toggleSidebar }) {
    const location = useLocation();
    const navigate = useNavigate();
    const { user, logout } = useAuth();

    const pageTitles = {
        "/": "Dashboard",
        "/dashboard": "Dashboard",
        "/member-dashboard": "Member Dashboard",
        "/admin-dashboard": "Admin Dashboard",
        "/tasks": "My Tasks",
        "/create-task": "Create Task",
        "/workspace": "Workspace",
        "/calendar": "Calendar",
        "/profile": "My Profile"
    };

    const handleLogout = async () => {
        await logout();
        navigate("/login", { replace: true });
    };

    return (
        <nav className="navbar">
            <div className="navbar-left">
                <button
                    className="menu-btn"
                    onClick={toggleSidebar}
                    aria-label="Toggle sidebar"
                >
                    ☰
                </button>

                <h2>TaskFlow</h2>
            </div>

            <div className="navbar-right">
                <span className="page-title">
                    {pageTitles[location.pathname] || "TaskFlow"}
                </span>

                {user && (
                    <>
                        <NotificationBell />

                        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 uppercase">
                            {user.role}
                        </span>

                        <div
                            className="profile-icon"
                            title={`${user.name} (${user.email})`}
                        >
                            {user.name ? user.name.charAt(0).toUpperCase() : "U"}
                        </div>

                        <button
                            type="button"
                            onClick={handleLogout}
                            className="bg-red-500 hover:bg-red-600 text-white text-xs font-semibold px-3 py-1.5 rounded-lg"
                        >
                            Logout
                        </button>
                    </>
                )}
            </div>
        </nav>
    );
}

export default Navbar;
