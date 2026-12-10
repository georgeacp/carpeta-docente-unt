"use client";

import { titulosCatalogo } from "@/lib/academic-labels";

import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { RequestError } from "@/components/common/request-error";
import { useInstitutionalInvalidation, useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { apiFetchCatalogoAdmin } from "@/lib/api";
import { Asignaciones } from "./asignaciones";
import { Cursos } from "./cursos";
import { Usuarios } from "./usuarios";
import { Semestres } from "./semestres";
import { Configuracion } from "./configuracion";
import { MetricasCarpetas } from "./metricas-carpetas";
type CatalogSection =
  | "resumen"
  | "usuarios"
  | "cursos"
  | "semestres"
  | "asignaciones"
  | "configuracion";

export function CatalogPage({ section }: { section: CatalogSection }) {
  const { data, error, loading, reload } = useInstitutionalQuery(["admin-catalog"], apiFetchCatalogoAdmin, 60_000);

  const invalidate = useInstitutionalInvalidation();
  const onUpdated = () => invalidate("admin-catalog", "admin-config", "admin-extensions", "report-options", "report-preview");
  const aviso = error && <RequestError error={error} onRetry={reload} stale={!!data} pending={loading} />;

  if (section === "resumen") {
    return <MetricasCarpetas catalogo={data} cargando={loading && !data} aviso={aviso} />;
  }

  return (
    <div className="mt-6 min-w-0 space-y-5 px-4 lg:px-6">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <h1 className="text-2xl leading-8 font-medium tracking-[-0.2px] text-text-primary sm:text-[28px]">
            {titulosCatalogo[section]}
          </h1>
        </div>
        <Breadcrumbs
          items={[
            { label: "Gestión académica" },
            { label: titulosCatalogo[section] },
          ]}
          className="sm:pt-1.5"
        />
      </header>
      {aviso}
      {loading && !data && (
        <ContentSkeleton layout={section === "configuracion" ? "config" : "table"} />
      )}
      {data && (
        <>
          {section === "usuarios" && (
            <Usuarios catalogo={data} onUpdated={onUpdated} />
          )}
          {section === "cursos" && (
            <Cursos catalogo={data} onUpdated={onUpdated} />
          )}
          {section === "semestres" && (
            <Semestres catalogo={data} onUpdated={onUpdated} />
          )}
          {section === "asignaciones" && (
            <Asignaciones catalogo={data} onUpdated={onUpdated} />
          )}
          {section === "configuracion" && <Configuracion catalogo={data} />}
        </>
      )}
    </div>
  );
}
