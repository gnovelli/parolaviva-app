import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // non ritentare i 4xx (errori applicativi)
      retry: (count, error: unknown) => count < 1 && !(error as { clientError?: boolean })?.clientError,
      staleTime: 5 * 60 * 1000,
    },
  },
});
