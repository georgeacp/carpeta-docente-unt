"use client";

import { GeneradorReporte } from "./generador-reporte";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { RequestError } from "@/components/common/request-error";
import { useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { apiOpcionesReporte } from "@/lib/api";

export function ReportesAdmin() {
  const { data, error, loading, reload } = useInstitutionalQuery(["report-options"], apiOpcionesReporte, 60_000);
  return (
    <div className="min-w-0 mt-6 space-y-5 px-4 lg:px-6">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <h1 className="text-2xl leading-8 font-medium tracking-[-0.2px] text-text-primary sm:text-[28px]">Reportes docentes</h1>
          <p className="mt-1 text-sm leading-5 text-text-secondary">
            Consulta el avance de las carpetas y el estado de sus entregas por semestre.
          </p>
        </div>
        <Breadcrumbs
          items={[
            { label: "Gestión académica" },
            { label: "Reportes docentes" },
          ]}
          className="sm:pt-1.5"
        />
      </header>
      {error && <RequestError error={error} onRetry={reload} pending={loading} stale={!!data} />}
      {loading && !data && <ContentSkeleton layout="report-filters" />}
      {data && <GeneradorReporte opciones={data} />}
    </div>
  );
}
