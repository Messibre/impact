import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import "./index.css";
import { createQueryClient } from "./lib/queryClient";
import { forgetOldDrafts } from "./lib/draft";
import { routes } from "./routes";

void forgetOldDrafts();
const router = createBrowserRouter(routes);
const app = (
  <React.StrictMode>
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </React.StrictMode>
);
const root = document.getElementById("root")!;

if (root.firstElementChild) {
  // The home page is already in the HTML. Take it over once its code is here, so nothing flickers.
  const start = () => ReactDOM.hydrateRoot(root, app);
  if (router.state.initialized) start();
  else {
    const stop = router.subscribe((state) => {
      if (!state.initialized) return;
      stop();
      start();
    });
  }
} else {
  ReactDOM.createRoot(root).render(app);
}
