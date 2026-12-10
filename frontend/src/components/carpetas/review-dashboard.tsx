"use client";

import { useCallback } from "react";
import { useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { useFolderFilters } from "@/hooks/use-folder-filters";
import { apiFetchCarpetasRevisor, type CarpetaSummary } from "@/lib/api";
import { RequestError } from "@/components/common/request-error";
import { cn } from "@/utils/cn";
import { Button } from "@/components/tailgrids/core/button";
import { PendingButton } from "@/components/common/pending-button";
import { FolderFilters } from "./folder-filters";
import { FolderListState } from "./folder-list-state";
import { ReviewFolderTable } from "./review-folder-table";
import { ReviewQueue } from "./review-queue";

const alertas = [
  {
    id: "vencidos",
    label: "Hitos vencidos sin presentación",
    total: (c: CarpetaSummary) => c.seguimiento?.hitos_vencidos_sin_presentacion ?? 0,
  },
  {
    id: "fuera-de-plazo",
    label: "Entregas fuera de plazo",
    total: (c: CarpetaSummary) => c.seguimiento?.entregas_tardias ?? 0,
  },
  {
    id: "cierres-aprobados",
    label: "Cierres aprobados",
    total: (c: CarpetaSummary) => Number(c.estado_ciclo === "aprobada"),
  },
];

const ordenPresentacion = (c: CarpetaSummary) =>
  c.entrega_pendiente ? Date.parse(c.entrega_pendiente.enviada_en) : Number.POSITIVE_INFINITY;

export function ReviewDashboard({ seguimiento = false }: { seguimiento?: boolean }) {
  const load = useCallback((signal: AbortSignal) => apiFetchCarpetasRevisor("todos", signal), []);
  const { data, error, loading, reload } = useInstitutionalQuery(["review-folders"], load);
  const carpetas = data?.carpetas ?? [];
  const filters = useFolderFilters(carpetas, seguimiento ? "alerta" : "cola");
  const alerta = alertas.find((item) => item.id === filters.get("alerta"));
  const soloReenvios = filters.get("cola") === "reenvios";
  const pendientes = filters.filtered.filter((carpeta) =>
    carpeta.seguimiento?.pendiente_revision ?? ["enviada", "reenviada"].includes(carpeta.estado_ciclo),
  );
  const reenvios = pendientes.filter((carpeta) => carpeta.entrega_pendiente
    ? carpeta.entrega_pendiente.numero > 1
    : carpeta.estado_ciclo === "reenviada");
  const visibles = seguimiento
    ? filters.filtered.filter((carpeta) => !alerta || alerta.total(carpeta) > 0)
    : (soloReenvios ? reenvios : pendientes).sort((a, b) =>
        ordenPresentacion(a) - ordenPresentacion(b) ||
        (a.entrega_pendiente?.id ?? a.id) - (b.entrega_pendiente?.id ?? b.id));
  const title = seguimiento ? "Seguimiento de carpetas" : "Entregas pendientes";
  const listTitle = seguimiento ? "Carpetas de la escuela" : "Cola de revisión";
  const unit = seguimiento ? "carpeta" : "entrega";

  return (
    <div className="mt-6 min-w-0 space-y-5 px-4 lg:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl leading-8 font-medium tracking-[-0.2px] text-text-primary sm:text-[28px]">{title}</h1>
          <p className="mt-1 text-sm leading-5 text-text-secondary">
            {seguimiento
              ? "Consulta los plazos, el avance documental y el estado de las carpetas de tu escuela."
              : "Revisa las entregas en orden de presentación y concluye el dictamen."}
          </p>
        </div>
        <div className="flex flex-col items-start gap-3 sm:items-end">
          <Breadcrumbs
            items={[
              { label: "Dirección de Escuela" },
              { label: title },
            ]}
          />
          <PendingButton appearance="outline" onPress={reload} isPending={loading} pendingLabel="Actualizando…">
            Actualizar
          </PendingButton>
        </div>
      </header>

      {error && (
        <RequestError error={error} onRetry={reload} pending={loading} stale={!!data} />
      )}

      {data && seguimiento && (
        <div className="space-y-2">
          <h2 id="tracking-filter-title" className="text-sm font-semibold text-text-primary">Filtrar por situación</h2>
          <div role="group" aria-labelledby="tracking-filter-title" className="grid gap-1 border-y border-card-border py-2 sm:grid-cols-3 sm:gap-3">
            {alertas.map((item) => {
              const selected = alerta?.id === item.id;
              const total = filters.filtered.reduce((sum, carpeta) => sum + item.total(carpeta), 0);
              return (
                <Button
                  key={item.id}
                  appearance="ghost"
                  aria-pressed={selected}
                  onPress={() => filters.set("alerta", selected ? "" : item.id)}
                  className={cn(
                    "h-auto min-h-11 justify-start gap-3 px-3 py-2 text-left text-text-secondary sm:min-h-16 sm:flex-col sm:items-start sm:justify-center sm:gap-1",
                    selected && "bg-brand-100 text-brand-600",
                  )}
                >
                  <span className="text-xl leading-6 font-semibold tabular-nums text-text-primary">{total}</span>
                  <span>{item.label}</span>
                </Button>
              );
            })}
          </div>
        </div>
      )}

      {(!!carpetas.length || filters.hasFilters) && (
        <FolderFilters carpetas={carpetas} filters={filters} director showStatus={seguimiento || !!filters.get("estado")} />
      )}

      {(data || loading) && (
        <section aria-labelledby="review-list-title" aria-busy={loading} className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 id="review-list-title" className="text-base font-semibold text-text-primary">{listTitle}</h2>
              {data && (
                <p aria-live="polite" className="text-sm text-text-secondary tabular-nums">
                  {visibles.length} {unit}{visibles.length === 1 ? "" : "s"}
                </p>
              )}
            </div>
            {data && !seguimiento && (
              <Button
                appearance="outline"
                aria-pressed={soloReenvios}
                onPress={() => filters.set("cola", soloReenvios ? "" : "reenvios")}
                className={cn("min-h-11", soloReenvios && "border-brand-500 bg-brand-100 text-brand-600")}
              >
                Reenvíos <span className="ml-2 tabular-nums">{reenvios.length}</span>
              </Button>
            )}
          </div>
          <div className={cn(
            "min-w-0 overflow-hidden rounded-xl border border-card-border bg-card-background",
            seguimiento && ((loading && !data) || visibles.length > 0) && "p-4 sm:p-5",
          )}>
            {loading && !data ? (
              <ContentSkeleton layout={seguimiento ? "review-table" : "folders"} />
            ) : visibles.length ? (
              seguimiento ? <ReviewFolderTable carpetas={visibles} /> : <ReviewQueue carpetas={visibles} />
            ) : data ? (
              <FolderListState
                title={filters.hasFilters
                  ? `No hay ${seguimiento ? "carpetas" : "entregas"} para mostrar`
                  : seguimiento ? "Aún no hay carpetas para seguir" : "No hay entregas pendientes de revisión"}
                description={filters.hasFilters ? "Cambia los filtros para ver más resultados." :
                  seguimiento ? "Las carpetas aparecen al registrar una asignación." :
                  "Las entregas aparecerán aquí cuando un docente las presente para revisión."}
                retryLabel={filters.hasFilters ? "Limpiar filtros" : undefined}
                onRetry={filters.hasFilters ? filters.clear : undefined}
              />
            ) : null}
          </div>
        </section>
      )}
    </div>
  );
}
