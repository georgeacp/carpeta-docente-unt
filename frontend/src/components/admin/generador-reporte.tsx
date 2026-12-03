"use client";

import { useState } from "react";
import { FiltroReporte } from "./filtro-reporte";
import { ResultadoReporte } from "./resultado-reporte";
import { Button } from "@/components/tailgrids/core/button";
import { useI18n } from "@/context/i18n-context";
import type { FiltrosReporte, OpcionesReporte } from "@/lib/api";

const tipos = ["avance", "docente", "pendientes"] as const;
const hitos = ["inicio", "seguimiento", "cierre"] as const;

interface GeneradorReporteProps {
  opciones: OpcionesReporte;
}

export function GeneradorReporte({ opciones }: GeneradorReporteProps) {
  const { t } = useI18n();
  const [filtros, setFiltros] = useState<FiltrosReporte>({
    tipo: "avance",
    semestre_id: String(opciones.semestres.find((s) => s.activo)?.id ?? ""),
    curso_id: "", docente_id: "", seccion: "", hito: "",
  });
  const [generado, setGenerado] = useState<{ id: number; filtros: FiltrosReporte } | null>(null);
  const [anuncio, setAnuncio] = useState("");
  const necesitaDocente = filtros.tipo === "docente" && !filtros.docente_id;

  function actualizar(cambios: Partial<FiltrosReporte>) {
    setFiltros((actuales) => ({ ...actuales, ...cambios }));
    if (generado) setAnuncio(t("reportes.filtersUpdated"));
    setGenerado(null);
  }

  return (
    <>
      <p role="status" aria-atomic="true" className="sr-only">{anuncio}</p>
      <form
        className="space-y-4 rounded-xl border border-card-border bg-card-background p-4 sm:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (!necesitaDocente) setGenerado((actual) => ({ id: (actual?.id ?? 0) + 1, filtros }));
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <FiltroReporte etiqueta={t("reportes.type")} valor={filtros.tipo}
            opciones={tipos.map((id) => ({ id, nombre: t(`reportes.${id}`) }))}
            cambiar={(tipo) => actualizar({ tipo: tipo as FiltrosReporte["tipo"], hito: "" })} />
          <FiltroReporte etiqueta={t("modules.semester")} valor={filtros.semestre_id} opciones={opciones.semestres} vacio={t("reportes.allSemesters")}
            cambiar={(semestre_id) => actualizar({ semestre_id })} />
          <FiltroReporte etiqueta={t("modules.teacher")} valor={filtros.docente_id} opciones={opciones.docentes}
            vacio={t(filtros.tipo === "docente" ? "reportes.selectTeacher" : "reportes.allTeachers")}
            cambiar={(docente_id) => actualizar({ docente_id })} />
          <FiltroReporte etiqueta={t("modules.course")} valor={filtros.curso_id} opciones={opciones.cursos} vacio={t("reportes.allCourses")}
            cambiar={(curso_id) => actualizar({ curso_id })} />
          <FiltroReporte etiqueta={t("reportes.section")} valor={filtros.seccion} vacio={t("reportes.allSections")}
            opciones={opciones.secciones.map((seccion) => ({ id: seccion, nombre: seccion }))}
            cambiar={(seccion) => actualizar({ seccion })} />
          {filtros.tipo === "pendientes" && (
            <FiltroReporte etiqueta={t("reportes.milestone")} valor={filtros.hito} vacio={t("reportes.allMilestones")}
              opciones={hitos.map((id) => ({ id, nombre: t(`modules.${id}`) }))}
              cambiar={(hito) => actualizar({ hito })} />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" isDisabled={necesitaDocente}
            className="focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500">
            {t("reportes.generate")}
          </Button>
          {necesitaDocente && <p className="text-sm text-text-secondary">{t("reportes.teacherRequired")}</p>}
        </div>
      </form>
      {generado && (
        <ResultadoReporte key={generado.id} filtros={generado.filtros} onStatus={setAnuncio} />
      )}
    </>
  );
}
