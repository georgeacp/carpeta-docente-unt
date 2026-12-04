"use client";

import { CourseFolder } from "@/components/carpetas/course-folder";
import { FolderListState } from "@/components/carpetas/folder-list-state";
import { SummaryStrip } from "@/components/carpetas/summary-strip";
import { useI18n } from "@/context/i18n-context";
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
  const { t } = useI18n();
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
    <div className="space-y-8 px-4 py-7 sm:px-7 lg:px-10 lg:py-9">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary sm:text-[28px]">
          {t("docente.title")}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">
          {t("docente.desc")}
        </p>
      </div>

      <SummaryStrip
        loading={loading && !data}
        items={[
          {
            label: t("docente.kpiFolders"),
            value: !data ? "—" : carpetas.length,
            hint: t("docente.kpiTeachingLoad"),
          },
          {
            label: t("docente.kpiProgress"),
            value: !data ? "—" : `${promedioAvance}%`,
            hint: t("docente.kpiRequired"),
          },
          {
            label: t("docente.kpiApproved"),
            value: !data ? "—" : totalAprobadas,
            hint: t("docente.kpiInReview", { count: totalEntregadas }),
          },
          {
            label: t("docente.kpiObs"),
            value: !data ? "—" : totalObservadas,
            hint:
              totalObservadas > 0
                ? t("docente.kpiNewVersion")
                : t("docente.kpiNoObs"),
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
            {t("docente.alertObs", { count: totalObservadas })}
          </p>
          <p className="text-sm leading-6">{t("docente.alertHint")}</p>
        </div>
      )}

      {error && data && <RequestError error={error} onRetry={reload} stale pending={loading} />}
      <section aria-labelledby="course-list-title" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2
            id="course-list-title"
            className="text-base font-semibold text-text-primary"
          >
            {t("docente.coursesTitle")}
          </h2>
          {!!data && (
            <span className="text-sm tabular-nums text-text-tertiary">
              {t("docente.foldersCount", { count: visibles.length })}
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
              <FolderListState title={t("folders.errorTitle")} description={t("folders.errorHint")} retryLabel={t("common.retry")} onRetry={reload} />
            )
          ) : visibles.length === 0 ? (
            <FolderListState
              title={t(filters.hasFilters ? "modules.noResults" : "docente.emptyTitle")}
              description={t(filters.hasFilters ? "modules.noResultsHint" : "docente.emptyHint")}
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
