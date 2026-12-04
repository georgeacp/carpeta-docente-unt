"use client";

import { useCallback } from "react";
import { useI18n } from "@/context/i18n-context";
import { useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { useFolderFilters } from "@/hooks/use-folder-filters";
import { apiFetchCarpetasRevisor } from "@/lib/api";
import { RequestError } from "@/components/common/request-error";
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
  const { t } = useI18n();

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
    <div className="space-y-6 px-4 py-7 sm:px-7 lg:px-10 lg:py-9">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">
            {t(seguimiento ? "modules.tracking" : "modules.inbox")}
          </h1>
          <p className="mt-2 text-sm text-text-secondary">
            {t(seguimiento ? "modules.trackingHint" : "modules.inboxHint")}
          </p>
        </div>
        <Button appearance="outline" onPress={reload} isDisabled={loading}>
          {t("modules.refresh")}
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
            label: t("modules.folders"),
            value: data ? todas.length : "—",
            hint: t("modules.filtered"),
          },
          {
            label: t("modules.pendingReview"),
            value: data ? pendientes.length : "—",
            hint: t("modules.formalSubmissions"),
          },
          {
            label: t("modules.observada"),
            value: data
              ? todas.filter((c) => c.estado_ciclo === "observada").length
              : "—",
            hint: t("modules.corrections"),
          },
          {
            label: t("modules.aprobada"),
            value: data
              ? todas.filter((c) => c.estado_ciclo === "aprobada").length
              : "—",
            hint: t("modules.finalApproval"),
          },
        ]}
      />
      {seguimiento && (
        <div className="flex flex-wrap gap-x-8 gap-y-3 text-sm text-text-secondary">
          <p>
            {t("modules.overdue")}:{" "}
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
            {t("modules.late")}:{" "}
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
        aria-label={t(seguimiento ? "modules.tracking" : "modules.inbox")}
        aria-busy={loading}
        className="min-w-0 overflow-hidden rounded-xl border border-card-border"
      >
        {loading && !data ? (
          <ContentSkeleton layout="folders" />
        ) : visibles.length ? (
          <ReviewFolderTable carpetas={visibles} />
        ) : data ? (
          <FolderListState
            title={t(filters.hasFilters ? "modules.noResults" : seguimiento ? "review.emptyTracking" : "review.emptyInbox")}
            description={t(filters.hasFilters ? "modules.noResultsHint" : seguimiento ? "review.emptyTrackingHint" : "review.emptyInboxHint")}
          />
        ) : null}
      </section>
    </div>
  );
}
