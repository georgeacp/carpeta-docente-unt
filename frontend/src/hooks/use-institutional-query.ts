"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/auth-context";
import { ApiError } from "@/lib/api-error";

export const institutionalQueryRoot = "institutional";

function accessDenied(error: unknown) {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}

export function useInstitutionalInvalidation() {
  const client = useQueryClient();
  const { querySession } = useAuth();

  return (...groups: string[]) => {
    if (querySession.signal.aborted) return;
    void client.invalidateQueries({
      predicate: ({ queryKey }) =>
        queryKey[0] === institutionalQueryRoot &&
        queryKey[1] === querySession.id &&
        groups.some((group) => group === queryKey[2]),
    });
  };
}

export function useInstitutionalQuery<T>(
  key: readonly [string, ...unknown[]],
  load: (signal: AbortSignal) => Promise<T>,
  staleTime = 30_000,
  conservarDatos = false,
) {
  const client = useQueryClient();
  const { querySession, usuario, cargando } = useAuth();
  const queryKey = [institutionalQueryRoot, querySession.id, ...key] as const;
  const query = useQuery({
    queryKey,
    // Keep in-flight reads shared across route transitions. The session signal
    // also covers requests without observers when the user changes accounts.
    queryFn: () => load(querySession.signal),
    enabled: !cargando && !!usuario && !querySession.signal.aborted,
    // The first key segment after the group identifies the placeholder scope.
    placeholderData: conservarDatos && !cargando && usuario && !querySession.signal.aborted
      ? (anterior, consulta) =>
        consulta?.queryKey[1] === querySession.id &&
        consulta.queryKey[2] === key[0] &&
        consulta.queryKey[3] === key[1]
        ? anterior : undefined
      : undefined,
    staleTime,
    gcTime: 5 * 60_000,
    retry: (count, error) =>
      count < 1 && (!(error instanceof ApiError) || error.status === null || error.status >= 500),
  });
  const reload = () => query.refetch({ cancelRefetch: false });

  return {
    data: accessDenied(query.error) ? undefined : query.data,
    error: query.error,
    loading: query.isFetching || query.isPlaceholderData || (cargando && query.isPending),
    isPlaceholderData: query.isPlaceholderData,
    reload,
    setData: (value: T) => {
      if (querySession.signal.aborted || accessDenied(client.getQueryState(queryKey)?.error)) return;
      void client.cancelQueries({ queryKey, exact: true });
      client.setQueryData(queryKey, value);
    },
  };
}
