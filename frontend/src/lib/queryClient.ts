import { QueryClient } from "@tanstack/react-query";
import { toFailure } from "./api";

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        // A clear "no" (4xx) does not become a yes by asking again.
        retry: (count, err) => {
          const { status } = toFailure(err);
          return count < 2 && (status === null || status >= 500);
        },
      },
    },
  });
