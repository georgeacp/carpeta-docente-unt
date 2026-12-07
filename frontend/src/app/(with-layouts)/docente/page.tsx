"use client";

import { CourseFolder } from "@/components/carpetas/course-folder";
import { FolderListState } from "@/components/carpetas/folder-list-state";
import { SummaryStrip } from "@/components/carpetas/summary-strip";
import { apiFetchMisCarpetas } from "@/lib/api";
import { Suspense } from "react";
import { FolderFilters } from "@/components/carpetas/folder-filters";
import { useFolderFilters } from "@/hooks/use-folder-filters";
import { useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { ApiError } from "@/lib/api-error";
import { RequestError } from "@/components/common/request-error";

export default function DocenteDashboardPage() {
  return (
    <Suspense fallback={<ContentSkeleton layout="folders" />}>
      <DocenteDashboard />
    </Suspense>
  );
}

function DocenteDashboard() {
  const { data, loading, error, reload } = useInstitutionalQuery(["my-folders"], apiFetchMisCarpetas);
  const carpetas = data ?? [];

  const filters = useFolderFilters(carpetas);
  const visibles = filters.filtered;

  const totalObservadas = carpetas.reduce(
    (acc, c) => acc + c.metricas.observadas,
    0,
  );

  const totalAprobadas = carpetas.reduce(
    (acc, c) => acc + c.metricas.aprobadas,
    0,
  );

  const totalEntregadas = carpetas.reduce(
    (acc, c) => acc + c.metricas.entregadas,
    0,
  );

  const promedioAvance =
    carpetas.length > 0
      ? Math.round(
          carpetas.reduce((acc, c) => acc + c.metricas.porcentaje_avance, 0) /
            carpetas.length,
        )
      : 0;

  return (
    <div className="mt-6 space-y-5 px-4 lg:px-6">
      <div>
        <h1 className="text-2xl leading-8 font-medium tracking-[-0.2px] text-text-primary sm:text-[28px]">
          Mis carpetas
        </h1>
        <p className="mt-1 max-w-2xl text-sm leading-5 text-text-secondary">
          Organice los documentos de sus cursos y revise las observaciones del Director de Escuela.
        </p>
      </div>

      <SummaryStrip
        loading={loading && !data}
        items={[
          {
            label: "Carpetas asignadas",
            value: !data ? "—" : carpetas.length,
            hint: "Carga lectiva activa",
          },
          {
            label: "Avance documental",
            value: !data ? "—" : `${promedioAvance}%`,
            hint: "Promedio de documentos obligatorios",
          },
          {
            label: "Documentos aprobados",
            value: !data ? "—" : totalAprobadas,
            hint: `${totalEntregadas} documentos cargados sin dictamen`,
          },
          {
            label: "Observaciones pendientes",
            value: !data ? "—" : totalObservadas,
            hint:
              totalObservadas > 0
                ? "Revise los comentarios del Director"
                : "Sin observaciones pendientes",
            attention: totalObservadas > 0,
          },
        ]}
      />

      {!!data && totalObservadas > 0 && (
        <div
          role="status"
          className="flex flex-col gap-1 rounded-xl bg-badge-warning-background px-5 py-4 text-badge-warning-text"
        >
          <p className="text-sm font-medium">
            {`Ítems documentales con observaciones: ${totalObservadas}.`}
          </p>
          <p className="text-sm leading-6">Abra la carpeta correspondiente para revisar los comentarios y preparar una nueva versión.</p>
        </div>
      )}

      {error && data && <RequestError error={error} onRetry={reload} stale pending={loading} />}
      <section aria-labelledby="course-list-title" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2
            id="course-list-title"
            className="text-base font-semibold text-text-primary"
          >
            Carpetas por curso
          </h2>
          {!!data && (
            <span className="text-sm tabular-nums text-text-tertiary">
              {visibles.length === 1 ? `${visibles.length} carpeta` : `${visibles.length} carpetas`}
            </span>
          )}
        </div>
        {(carpetas.length > 0 || filters.hasFilters) && (
          <FolderFilters carpetas={carpetas} filters={filters} />
        )}
        <div
          aria-busy={loading}
          className="overflow-hidden rounded-xl border border-card-border bg-card-background"
        >
          {loading && !data ? (
            <ContentSkeleton layout="folders" />
          ) : error && !data ? (
            error instanceof ApiError && (error.status === 401 || error.status === 403) ? (
              <div className="p-6"><RequestError error={error} onRetry={reload} /></div>
            ) : (
              <FolderListState title="No pudimos cargar las carpetas" description="Compruebe su conexión y vuelva a intentarlo." retryLabel="Volver a intentar" onRetry={reload} />
            )
          ) : visibles.length === 0 ? (
            <FolderListState
              title={filters.hasFilters ? "No hay carpetas para mostrar" : "Aún no tiene carpetas asignadas"}
              description={filters.hasFilters ? "Prueba otros filtros o consulta el seguimiento general." : "Sus cursos aparecerán aquí cuando se registre su carga lectiva. Puede consultar con el administrador académico."}
            />
          ) : (
            visibles.map((carpeta) => (
              <CourseFolder key={carpeta.id} carpeta={carpeta} />
            ))
          )}
        </div>
      </section>
    </div>
  );
}
