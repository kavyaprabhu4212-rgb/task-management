import { useAuth } from "../context/AuthContext";
import AdminDashboard from "./AdminDashboard";
import MemberDashboard from "./MemberDashboard";

function Dashboard() {
    const { user } = useAuth();

    if (user?.role === "admin") {
        return <AdminDashboard />;
    }

    return <MemberDashboard />;
}

export default Dashboard;
