import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { ReactNode } from "react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { createQueryClient } from "../src/lib/queryClient";
import { routes } from "../src/routes";

/** Opens the real app at an address, with its real routes. */
export function openPage(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const queries = createQueryClient();
  return { router, ...render(<QueryClientProvider client={queries}><RouterProvider router={router} /></QueryClientProvider>) };
}

export function wrapper() {
  const queries = createQueryClient();
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={queries}>{children}</QueryClientProvider>;
}
