"use client";

import { FolderStatus } from "@/components/carpetas/folder-status";
import { resolveDocenteAction } from "@/components/carpetas/teacher-tasks";
import Link from "@/components/common/guarded-link";
import { Badge } from "@/components/tailgrids/core/badge";
import { Progress } from "@/components/tailgrids/core/progress";
import { formatAcademicDeadline } from "@/lib/academic-dates";
import type { CarpetaSummary } from "@/lib/api";
import { cn } from "@/utils/cn";
import { Calendar } from "@tailgrids/icons";

export type CourseFolderRowMode = "por-hacer" | "todas";

export function CourseFolder({
  carpeta,
  mode = "todas",
  returnQuery = "",
}: {
  carpeta: CarpetaSummary;
  mode?: CourseFolderRowMode;
  returnQuery?: string;
}) {
  const { curso, metricas } = carpeta;
  const accion = carpeta.accion_principal;
  const action = resolveDocenteAction(carpeta, returnQuery);
  const highlighted =
    action.tipo === "observaciones" || action.tipo === "presentar";

  return (
    <article className="rounded-xl border border-card-border bg-card-surface-area px-4 py-3.5 transition-colors hover:border-brand-500/40">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.65fr)_minmax(12rem,1.1fr)_9.5rem_11.5rem] lg:items-center lg:gap-4">
        {/* Columna 1: Curso, sección e ítem observado */}
        <div className="min-w-0 space-y-1 wrap-anywhere">
          <p className="text-xs font-medium tabular-nums text-text-tertiary">
            {curso.codigo} · Sección {carpeta.seccion} ·{" "}
            {carpeta.semestre.nombre}
          </p>
          <h3 className="text-sm font-semibold leading-5 text-text-primary">
            <Link
              href={action.href}
              className="rounded-sm transition-colors hover:text-brand-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
            >
              {curso.nombre}
            </Link>
          </h3>
          {(action.itemHref || metricas.observadas > 0) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-xs">
              {metricas.observadas > 0 && (
                <span className="font-medium tabular-nums text-badge-warning-text">
                  {metricas.observadas === 1
                    ? "1 ítem observado"
                    : `${metricas.observadas} ítems observados`}
                </span>
              )}
              {action.itemHref && (
                <Link
                  href={action.itemHref}
                  className="rounded-sm font-medium text-brand-600 underline underline-offset-4 hover:text-brand-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
                >
                  Ir al ítem observado
                </Link>
              )}
            </div>
          )}
        </div>

        {/* Columna 2: Hito y fecha límite / Avance */}
        {mode === "por-hacer" && accion ? (
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-secondary">
              <span className="font-medium text-text-primary">{accion.hito}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar
                  className="size-3.5 shrink-0 text-icon-tertiary"
                  aria-hidden="true"
                />
                <time dateTime={accion.fecha_limite} className="tabular-nums">
                  {formatAcademicDeadline(accion.fecha_limite)}
                </time>
              </span>
            </div>
            {(accion.vencida || accion.prorrogada) && (
              <div className="flex flex-wrap gap-1.5">
                {accion.vencida && (
                  <Badge size="sm" color="warning">
                    Plazo vencido
                  </Badge>
                )}
                {accion.prorrogada && (
                  <Badge size="sm" color="primary">
                    Prórroga
                  </Badge>
                )}
              </div>
            )}
            {accion.tipo === "preparar" && (
              <p className="text-xs text-text-tertiary">
                {accion.documentos_faltantes
                  ? `${accion.documentos_faltantes} ${accion.documentos_faltantes === 1 ? "documento obligatorio pendiente" : "documentos obligatorios pendientes"}`
                  : "Cargue un documento de este hito."}
              </p>
            )}
          </div>
        ) : (
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="tabular-nums text-text-secondary">
                {`${metricas.completadas_obligatorias}/${metricas.total_obligatorias} obligatorios`}
              </span>
              <span className="font-semibold tabular-nums text-text-primary">
                {metricas.porcentaje_avance}%
              </span>
            </div>
            <Progress progress={metricas.porcentaje_avance} className="max-w-full" />
            {accion && (
              <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-text-tertiary">
                <span className="font-medium text-text-secondary">
                  {accion.hito}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Calendar
                    className="size-3.5 shrink-0 text-icon-tertiary"
                    aria-hidden="true"
                  />
                  <time dateTime={accion.fecha_limite} className="tabular-nums">
                    {formatAcademicDeadline(accion.fecha_limite)}
                  </time>
                </span>
                {accion.vencida ? (
                  <span className="font-medium text-badge-warning-text">
                    · Plazo vencido
                  </span>
                ) : accion.prorrogada ? (
                  <span className="font-medium text-brand-600">· Prórroga</span>
                ) : null}
              </p>
            )}
          </div>
        )}

        {/* Columna 3: Estado */}
        <div className="flex items-center">
          <FolderStatus carpeta={carpeta} />
        </div>

        {/* Columna 4: Acción principal */}
        <div className="lg:flex lg:justify-end">
          <Link
            href={action.href}
            aria-label={`${action.label} de ${curso.nombre}, sección ${carpeta.seccion}`}
            className={cn(
              "inline-flex min-h-11 w-full items-center justify-center rounded-lg px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:min-h-10 lg:w-44",
              highlighted
                ? "border border-brand-500/40 bg-brand-100 text-brand-600 hover:bg-brand-500 hover:text-white"
                : "border border-button-primary-outline-stroke text-text-primary hover:border-brand-500 hover:bg-brand-100 hover:text-brand-600",
            )}
          >
            {action.label}
          </Link>
        </div>
      </div>
    </article>
  );
}
