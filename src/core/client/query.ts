import { QueryClient } from "@tanstack/react-query";
import { queryRetry, queryRetryDelay } from "./api";

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: queryRetry,
        retryDelay: queryRetryDelay,
        refetchOnWindowFocus: true,
      },
    },
  });
}
