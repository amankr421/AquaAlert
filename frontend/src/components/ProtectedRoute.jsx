import { Navigate, useLocation } from "react-router-dom";
import { getStoredAuth, isAdminAuth } from "../lib/auth";

export default function ProtectedRoute({ children }) {
  const location = useLocation();
  const auth = getStoredAuth();

  if (!auth?.token) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (!isAdminAuth(auth)) {
    return <Navigate to="/login" replace state={{ reason: "admin-only" }} />;
  }

  return children;
}
