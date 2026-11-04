import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import "./index.css";

const App = lazy(() => import("./App.jsx"));
const LoginPage = lazy(() => import("./pages/LoginPage.jsx"));
const PublicDashboardPage = lazy(() => import("./pages/PublicDashboardPage.jsx"));
const PublicFeedbackPage = lazy(() => import("./pages/PublicFeedbackPage.jsx"));

function isMobileKioskMode() {
	if (typeof window === "undefined") return false;
	const query = new URLSearchParams(window.location.search);
	const queryFlag = query.get("kiosk") === "1";
	const envFlag = String(import.meta.env.VITE_MOBILE_KIOSK || "false").toLowerCase() === "true";
	const savedFlag = window.localStorage.getItem("aquaalert_kiosk") === "1";

	if (queryFlag) window.localStorage.setItem("aquaalert_kiosk", "1");

	const mobileScreen = window.matchMedia("(max-width: 900px)").matches;
	return mobileScreen && (queryFlag || savedFlag || envFlag);
}

function RootEntry() {
	if (isMobileKioskMode()) {
		return <Navigate to="/public" replace />;
	}

	return (
		<ProtectedRoute>
			<App />
		</ProtectedRoute>
	);
}

function RouteFallback() {
	return <div className="min-h-screen grid place-items-center text-white/70">Loading AquaAlert...</div>;
}

ReactDOM.createRoot(document.getElementById("root")).render(
	<BrowserRouter>
		<Suspense fallback={<RouteFallback />}>
			<Routes>
				<Route path="/login" element={<LoginPage />} />
				<Route path="/public" element={<PublicDashboardPage />} />
				<Route path="/public/feedback" element={<PublicFeedbackPage />} />
				<Route path="/" element={<RootEntry />} />
				<Route path="*" element={<Navigate to="/" replace />} />
			</Routes>
		</Suspense>
	</BrowserRouter>
);
