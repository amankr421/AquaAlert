import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import "./index.css";

const Landing = lazy(() => import("./pages/Landing"));
const Workspace = lazy(() => import("./App"));
const StaffAccounts = lazy(() => import("./pages/StaffAccounts"));
const Login = lazy(() => import("./pages/LoginPage"));
const Citizen = lazy(() => import("./pages/PublicDashboardPage"));
const PublicFeedback = lazy(() => import("./pages/PublicFeedbackPage"));
const Dashboard = lazy(() => import("./pages/Monitoring"));
const Live = lazy(() => import("./pages/Monitoring").then((module) => ({ default: module.LiveMonitoring })));
const TankDetail = lazy(() => import("./pages/Monitoring").then((module) => ({ default: module.TankDetail })));
const Registry = lazy(() => import("./pages/Registry"));
const VillageDetail = lazy(() => import("./pages/Registry").then((module) => ({ default: module.VillageDetail })));
const TankMap = lazy(() => import("./pages/TankMap"));
const Alerts = lazy(() => import("./pages/Operations"));
const AlertDetail = lazy(() => import("./pages/Operations").then((module) => ({ default: module.AlertDetail })));
const Notifications = lazy(() => import("./pages/Operations").then((module) => ({ default: module.Notifications })));
const Feedback = lazy(() => import("./pages/Operations").then((module) => ({ default: module.CitizenFeedback })));
const DataViews = lazy(() => import("./pages/DataViews"));
const QR = lazy(() => import("./pages/Tools").then((module) => ({ default: module.QRManagement })));
const Simulation = lazy(() => import("./pages/Tools").then((module) => ({ default: module.SimulationLab })));
const System = lazy(() => import("./pages/Tools").then((module) => ({ default: module.SystemView })));
const Settings = lazy(() => import("./pages/Tools").then((module) => ({ default: module.SettingsPage })));
const StaffHome = lazy(() => import("./pages/StaffRouter").then((module) => ({ default: module.StaffHome })));
const OperatorRoutes = lazy(() => import("./pages/StaffRouter").then((module) => ({ default: module.OperatorRoutes })));

ReactDOM.createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <Suspense fallback={<div className="state" role="status">Loading AquaAlert…</div>}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/public" element={<Citizen />} />
        <Route path="/public/tank/:code" element={<Citizen />} />
        <Route path="/public/feedback" element={<PublicFeedback />} />
        <Route path="/admin" element={<Workspace admin />}>
          <Route index element={<Dashboard />} />
          <Route path="live" element={<Live />} />
          <Route path="map" element={<TankMap />} />
          <Route path="registry" element={<Registry />} />
          <Route path="villages/:id" element={<VillageDetail />} />
          <Route path="tanks/:id" element={<TankDetail />} />
          <Route path="devices" element={<Registry devicePage />} />
          <Route path="alerts" element={<Alerts />} />
          <Route path="alerts/:id" element={<AlertDetail />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="feedback" element={<Feedback />} />
          <Route path="users" element={<StaffAccounts />} />
          <Route path="history" element={<DataViews key="admin-history" />} />
          <Route path="analytics" element={<DataViews key="analytics" analytics />} />
          <Route path="qr" element={<QR />} />
          <Route path="simulation" element={<Simulation />} />
          <Route path="system" element={<System />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route path="/staff" element={<Workspace />}>
          <Route index element={<StaffHome />} />
          <Route path="settings" element={<Settings />} />
          <Route path="alerts" element={<Alerts />} />
          <Route path="alerts/:id" element={<AlertDetail />} />
          <Route path="notifications" element={<Notifications />} />
          <Route element={<OperatorRoutes />}>
            <Route path="live" element={<Live />} />
            <Route path="history" element={<DataViews key="staff-history" />} />
            <Route path="tanks/:id" element={<TankDetail />} />
            <Route path="villages/:id" element={<VillageDetail />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  </BrowserRouter>,
);
