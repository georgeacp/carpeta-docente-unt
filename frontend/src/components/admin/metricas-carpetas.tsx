"use client";

import { useState, type ReactNode } from "react";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { SelectField } from "@/components/common/select-field";
import { Card } from "@/components/tailgrids/core/card";
import { Skeleton } from "@/components/tailgrids/core/skeleton";
import { titulosCatalogo } from "@/lib/academic-labels";
import type { CatalogoAdmin } from "@/lib/api";
import { AvancePorCurso } from "./avance-por-curso";
import { CarpetasPorEstado } from "./carpetas-por-estado";
import { EntregasPorCurso } from "./entregas-por-curso";
import { EvolucionEntregas } from "./evolucion-entregas";
import { IndicadoresSemestre } from "./indicadores-semestre";
import { calcularResumenMetricas } from "./resumen-metricas";
import { TotalesCatalogo } from "./totales-catalogo";

interface MetricasCarpetasProps {
  catalogo?: CatalogoAdmin;
  cargando: boolean;
  aviso: ReactNode;
}

const estiloSelector = "grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 sm:w-60 sm:shrink-0";

export function MetricasCarpetas({ catalogo, cargando, aviso }: MetricasCarpetasProps) {
  const [seleccion, setSeleccion] = useState("");
  const semestres = catalogo?.semestres ?? [];
  const semestre = semestres.find((item) => String(item.id) === seleccion)
    ?? semestres.find((item) => item.activo);
  const carpetasDelSemestre = catalogo?.asignaciones.filter((carpeta) => carpeta.semestre.id === semestre?.id) ?? [];
  const resumen = semestre ? calcularResumenMetricas(carpetasDelSemestre) : undefined;

  return (
    <div className="mt-6 min-w-0 space-y-5 px-4 lg:px-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl leading-8 font-medium tracking-[-0.2px] text-text-primary sm:text-[28px]">
            {titulosCatalogo.resumen}
          </h1>
          {cargando ? (
            <div aria-hidden="true" className="mt-1 flex h-5 items-center">
              <Skeleton className="h-3 w-40 rounded-sm bg-card-border motion-reduce:animate-none" />
            </div>
          ) : resumen && (
            <p className="mt-1 text-sm text-text-secondary" aria-live="polite">
              {resumen.totalCarpetas} {resumen.totalCarpetas === 1 ? "carpeta" : "carpetas"} en el semestre
            </p>
          )}
        </div>
        {cargando ? (
          <div aria-hidden="true" className={estiloSelector}>
            <span className="text-sm font-medium text-text-secondary">Semestre</span>
            <div className="flex h-11 items-center rounded-lg border border-input-border bg-input-background px-3">
              <Skeleton className="h-3 w-16 rounded-sm bg-card-border motion-reduce:animate-none" />
            </div>
          </div>
        ) : (
          <SelectField
            label="Semestre"
            value={semestre?.id ?? ""}
            onChange={setSeleccion}
            options={semestres}
            placeholder="Elija un semestre"
            disabled={semestres.length === 0}
            className={estiloSelector}
          />
        )}
      </header>
      {aviso}
      {(catalogo || cargando) && <IndicadoresSemestre resumen={resumen} cargando={cargando} />}
      {(cargando || catalogo) && (
        <section aria-labelledby="metricas-carpetas" className="space-y-3">
          <h2 id="metricas-carpetas" className="text-xl font-semibold tracking-tight text-text-primary">
            Avance de las carpetas
          </h2>
          {cargando ? <ContentSkeleton layout="summary" /> : catalogo && (
            <>
              {resumen && resumen.totalCarpetas > 0 ? (
                <Card className="grid min-w-0 divide-y divide-card-border p-0 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] xl:divide-x xl:divide-y-0">
                  <CarpetasPorEstado carpetas={carpetasDelSemestre} />
                  <AvancePorCurso carpetas={carpetasDelSemestre} />
                </Card>
              ) : (
                <Card>
                  <p role="status" className="text-sm text-text-secondary">
                    {semestre
                      ? "No hay carpetas en este semestre."
                      : semestres.length > 0
                        ? "Selecciona un semestre para consultar el avance de sus carpetas."
                        : "Aún no hay semestres registrados."}
                  </p>
                </Card>
              )}
              <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <EvolucionEntregas semestre={semestre} />
                <TotalesCatalogo catalogo={catalogo} semestre={semestre} carpetasDelSemestre={carpetasDelSemestre} />
              </div>
              {resumen && resumen.totalCarpetas > 0 && <EntregasPorCurso cursos={resumen.cursos} />}
            </>
          )}
        </section>
      )}
    </div>
  );
}
