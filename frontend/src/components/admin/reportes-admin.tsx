"use client";

import { GeneradorReporte } from "./generador-reporte";
import { RequestError } from "@/components/common/request-error";
import { useI18n } from "@/context/i18n-context";
import { useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { apiOpcionesReporte } from "@/lib/api";

export function ReportesAdmin() {
  const { t } = useI18n();
  const { data, error, loading, reload } = useInstitutionalQuery(["report-options"], apiOpcionesReporte, 60_000);
  return (
    <div className="min-w-0 space-y-6 px-4 py-7 sm:px-7 lg:px-10 lg:py-9">
      <header>
        <h1 className="text-2xl font-semibold text-text-primary">{t("modules.reportes")}</h1>
        <p className="mt-2 text-sm text-text-secondary">
          {t("reportes.hint")}
        </p>
      </header>
      {error && <RequestError error={error} onRetry={reload} pending={loading} stale={!!data} />}
      {loading && !data && <ContentSkeleton layout="form" />}
      {data && <GeneradorReporte opciones={data} />}
    </div>
  );
}
