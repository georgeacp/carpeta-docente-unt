"use client";

import { titulosCatalogo } from "@/lib/academic-labels";

import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { RequestError } from "@/components/common/request-error";
import { useInstitutionalInvalidation, useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { apiFetchCatalogoAdmin } from "@/lib/api";
import { SummaryStrip } from "@/components/carpetas/summary-strip";
import { Asignaciones } from "./asignaciones";
import { Cursos } from "./cursos";
import { Usuarios } from "./usuarios";
import { Semestres } from "./semestres";
import { Configuracion } from "./configuracion";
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

  return (
    <div className="mt-6 space-y-5 px-4 lg:px-6">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <h1 className="text-2xl leading-8 font-medium tracking-[-0.2px] text-text-primary sm:text-[28px]">
            {titulosCatalogo[section]}
          </h1>
          {section === "resumen" && (
            <p className="mt-1 text-sm leading-5 text-text-secondary">
              Organiza los cursos, responsables y requisitos documentales de la escuela.
            </p>
          )}
        </div>
        <Breadcrumbs
          items={[
            { label: "Gestión académica" },
            { label: section === "resumen" ? "Administración" : titulosCatalogo[section] },
          ]}
          className="sm:pt-1.5"
        />
      </header>
      {error && (
        <RequestError
          error={error}
          onRetry={reload}
          stale={!!data}
          pending={loading}
        />
      )}
      {loading && !data && (
        <ContentSkeleton layout={section === "resumen" ? "summary" : section === "configuracion" ? "config" : "table"} />
      )}
      {data && (
        <>
          {section === "resumen" && (
            <>
              <SummaryStrip
                items={[
                  {
                    label: "Usuarios",
                    value: data.usuarios.length,
                    hint: "Registrados en el catálogo",
                  },
                  {
                    label: "Cursos",
                    value: data.cursos.length,
                    hint: "Registrados en el catálogo",
                  },
                  {
                    label: "Semestres",
                    value: data.semestres.length,
                    hint: "Registrados en el catálogo",
                  },
                  {
                    label: "Asignaciones",
                    value: data.asignaciones.length,
                    hint: "Con carpeta docente generada",
                  },
                ]}
              />
              <p className="text-sm text-text-secondary">
                Selecciona los requisitos y fechas de cada hito. La primera carga exitosa de documentos bloquea esta configuración para todo el curso y semestre.
              </p>
            </>
          )}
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
