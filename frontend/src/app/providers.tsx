"use client";

import { NavigationGuardProvider } from "@/context/navigation-guard";
import { AuthProvider } from "@/context/auth-context";
import { I18nProvider } from "react-aria-components";
import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@/lib/api-error";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { useState } from "react";

export default function Providers({ children }: { children: React.ReactNode }) {
  // useState ensures the client is created once per request
  const [queryClient] = useState(() => {
    const queryCache = new QueryCache({
      onError(error, query) {
        if (query.queryKey[0] !== "institutional" || !(error instanceof ApiError)) return;
        if (error.status === 403) {
          query.setState({ data: undefined, dataUpdatedAt: 0 });
        } else if (error.status === 401) {
          for (const cached of queryCache.findAll({ queryKey: query.queryKey.slice(0, 2) })) {
            if (cached !== query) void cached.cancel({ revert: false, silent: true });
            cached.setState({ data: undefined, dataUpdatedAt: 0, error, status: "error", fetchStatus: "idle" });
          }
        }
      },
    });
    return new QueryClient({
      queryCache,
      defaultOptions: {
        queries: {
          refetchOnWindowFocus: false,
        },
      },
    });
  });

  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="es-PE">
        <NavigationGuardProvider><AuthProvider>{children}</AuthProvider></NavigationGuardProvider>
      </I18nProvider>
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
