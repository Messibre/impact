import { RouteObject } from "react-router-dom";
import AdminIssuePage from "./pages/admin/AdminIssuePage";
import CrashPage from "./pages/CrashPage";
import FounderDashboardPage from "./pages/founder/FounderDashboardPage";
import FounderLoginPage from "./pages/founder/FounderLoginPage";
import HomePage from "./pages/home/HomePage";
import NotFoundPage from "./pages/NotFoundPage";
import StoryPage from "./pages/story/StoryPage";

export const routes: RouteObject[] = [
  {
    errorElement: <CrashPage />,
    children: [
      { path: "/", element: <HomePage /> },
      { path: "/story/:certificateId", element: <StoryPage /> },
      { path: "/upload/:certificateId", element: <FounderLoginPage /> },
      { path: "/upload/:certificateId/dashboard", element: <FounderDashboardPage /> },
      { path: "/admin/issue", element: <AdminIssuePage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];
