"use client";

import { useCallback } from "react";
import { useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { useFolderFilters } from "@/hooks/use-folder-filters";
import { apiFetchCarpetasRevisor } from "@/lib/api";
import { RequestError } from "@/components/common/request-error";
import { cn } from "@/utils/cn";
import { Button } from "@/components/tailgrids/core/button";
import { FolderFilters } from "./folder-filters";
import { FolderListState } from "./folder-list-state";
import { SummaryStrip } from "./summary-strip";
import { ReviewFolderTable } from "./review-folder-table";

export function ReviewDashboard({
  seguimiento = false,
}: {
  seguimiento?: boolean;
}) {
  const load = useCallback(
    (signal: AbortSignal) => apiFetchCarpetasRevisor("todos", signal),
    [],
  );

  const { data, error, loading, reload } = useInstitutionalQuery(["review-folders"], load);
  const filters = useFolderFilters(data?.carpetas ?? []);
  const todas = filters.filtered;

  const pendientes = todas.filter(
    (c) =>
      c.seguimiento?.pendiente_revision ??
      ["enviada", "reenviada"].includes(c.estado_ciclo),
  );

  const visibles = seguimiento ? todas : pendientes;

  return (
    <div className="mt-6 space-y-5 px-4 lg:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl leading-8 font-medium tracking-[-0.2px] text-text-primary sm:text-[28px]">
            {seguimiento ? "Seguimiento de carpetas" : "Entregas pendientes"}
          </h1>
          <p className="mt-1 text-sm leading-5 text-text-secondary">
            {seguimiento ? "Consulta el avance de carga, las presentaciones y los resultados de revisión." : "Revisa las versiones presentadas y concluye el dictamen de cada entrega."}
          </p>
        </div>
        <Button appearance="outline" onPress={reload} isDisabled={loading}>
          Actualizar
        </Button>
      </header>
      {error && (
        <RequestError
          error={error}
          onRetry={reload}
          pending={loading}
          stale={!!data}
        />
      )}
      <SummaryStrip
        loading={loading && !data}
        items={[
          {
            label: "Carpetas",
            value: data ? todas.length : "—",
            hint: "Según los filtros seleccionados",
          },
          {
            label: "Pendientes de revisión",
            value: data ? pendientes.length : "—",
            hint: "Entregas formales presentadas",
          },
          {
            label: "Observadas",
            value: data
              ? todas.filter((c) => c.estado_ciclo === "observada").length
              : "—",
            hint: "Con dictamen observado",
          },
          {
            label: "Aprobadas",
            value: data
              ? todas.filter((c) => c.estado_ciclo === "aprobada").length
              : "—",
            hint: "Cierre integral aprobado",
          },
        ]}
      />
      {seguimiento && (
        <div className="flex flex-wrap gap-x-8 gap-y-3 text-sm text-text-secondary">
          <p>
            Hitos vencidos sin presentación:{" "}
            <strong className="text-text-primary">
              {!data
                ? "—"
                : todas.reduce(
                    (n, c) =>
                      n + (c.seguimiento?.hitos_vencidos_sin_presentacion ?? 0),
                    0,
                  )}
            </strong>
          </p>
          <p>
            Entregas fuera de plazo:{" "}
            <strong className="text-text-primary">
              {!data
                ? "—"
                : todas.reduce(
                    (n, c) => n + (c.seguimiento?.entregas_tardias ?? 0),
                    0,
                  )}
            </strong>
          </p>
        </div>
      )}
      {(!!data?.carpetas.length || filters.hasFilters) && (
        <FolderFilters carpetas={data?.carpetas ?? []} filters={filters} director />
      )}
      <section
        aria-label={seguimiento ? "Seguimiento de carpetas" : "Entregas pendientes"}
        aria-busy={loading}
        className={cn(
          "min-w-0 overflow-hidden rounded-xl border-[0.5px] border-card-border bg-card-background",
          !(loading && !data) && visibles.length > 0 && "p-4 sm:p-5",
        )}
      >
        {loading && !data ? (
          <ContentSkeleton layout="folders" />
        ) : visibles.length ? (
          <ReviewFolderTable carpetas={visibles} />
        ) : data ? (
          <FolderListState
            title={filters.hasFilters ? "No hay carpetas para mostrar" : seguimiento ? "Aún no hay carpetas para seguir" : "No hay entregas pendientes de revisión"}
            description={filters.hasFilters ? "Prueba otros filtros o consulta el seguimiento general." : seguimiento ? "Las carpetas aparecen al registrar una asignación." : "Las entregas aparecerán aquí cuando un docente las envíe."}
          />
        ) : null}
      </section>
    </div>
  );
}
