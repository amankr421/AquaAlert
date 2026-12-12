import { Navigate, Outlet } from "react-router-dom";
import { useWorkspace } from "../App";
import Alerts from "./Operations";
import Dashboard from "./Monitoring";

export function StaffHome() {
  return useWorkspace().worker ? <Alerts /> : <Dashboard />;
}

export function OperatorRoutes() {
  return useWorkspace().worker ? <Navigate to="/staff" replace /> : <Outlet />;
}
