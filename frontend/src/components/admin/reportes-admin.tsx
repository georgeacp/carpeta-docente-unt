"use client";

import { AdminNavigation } from "./admin-navigation";
import { GeneradorReporte } from "./generador-reporte";
import { RequestError } from "@/components/common/request-error";
import { useI18n } from "@/context/i18n-context";
import { useRemoteData } from "@/hooks/use-remote-data";
import { apiOpcionesReporte } from "@/lib/api";

export function ReportesAdmin() {
  const { t } = useI18n();
  const { data, error, loading, reload } = useRemoteData(apiOpcionesReporte);
  return (
    <div className="min-w-0 space-y-6 px-4 py-7 sm:px-7 lg:px-10 lg:py-9">
      <header>
        <h1 className="text-2xl font-semibold text-text-primary">{t("modules.reportes")}</h1>
        <p className="mt-2 text-sm text-text-secondary">
          {t("reportes.hint")}
        </p>
      </header>
      <AdminNavigation section="reportes" />
      {error && <RequestError error={error} onRetry={reload} pending={loading} stale={!!data} />}
      {loading && !data && <p role="status" className="text-sm text-text-secondary">{t("reportes.loadingFilters")}</p>}
      {data && <GeneradorReporte opciones={data} />}
    </div>
  );
}
