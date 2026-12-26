import type { ComponentType } from "react";
import { RouteObject } from "react-router-dom";
import CrashPage from "./pages/CrashPage";
import NotFoundPage from "./pages/NotFoundPage";

/** Every page is its own file, so a donor's phone loads only the story page. */
const page = (load: () => Promise<{ default: ComponentType }>): Pick<RouteObject, "lazy"> => ({
  lazy: async () => ({ Component: (await load()).default }),
});

export const routes: RouteObject[] = [
  {
    errorElement: <CrashPage />,
    HydrateFallback: () => null,
    children: [
      { path: "/", ...page(() => import("./pages/home/HomePage")) },
      { path: "/story/:certificateId", ...page(() => import("./pages/story/StoryPage")) },
      { path: "/upload/:certificateId", ...page(() => import("./pages/founder/FounderLoginPage")) },
      { path: "/upload/:certificateId/dashboard", ...page(() => import("./pages/founder/FounderDashboardPage")) },
      { path: "/admin/issue", ...page(() => import("./pages/admin/AdminIssuePage")) },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];
