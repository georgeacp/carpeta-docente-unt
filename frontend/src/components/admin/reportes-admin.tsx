"use client";

import { useState } from "react";
import { AdminNavigation } from "./admin-navigation";
import { ResultadoReporte } from "./resultado-reporte";
import { RequestError } from "@/components/common/request-error";
import { Button } from "@/components/tailgrids/core/button";
import { Select, SelectContent, SelectIndicator, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/tailgrids/core/select";
import { useI18n } from "@/context/i18n-context";
import { useRemoteData } from "@/hooks/use-remote-data";
import { apiOpcionesReporte, type FiltrosReporte, type OpcionesReporte } from "@/lib/api";

const tipos = ["avance", "docente", "pendientes"] as const;
const hitos = ["inicio", "seguimiento", "cierre"] as const;

function Filtro({
  etiqueta, valor, cambiar, opciones, vacio,
}: {
  etiqueta: string;
  valor: string;
  cambiar: (valor: string) => void;
  opciones: { id: string | number; nombre: string }[];
  vacio?: string;
}) {
  const prefijo = "opcion:";
  return (
    <Select
      className="min-w-0"
      value={prefijo + valor}
      onChange={(clave) => cambiar(String(clave ?? prefijo).slice(prefijo.length))}
    >
      <SelectLabel>{etiqueta}</SelectLabel>
      <SelectTrigger className="min-h-11 w-full min-w-0">
        <SelectValue />
        <SelectIndicator />
      </SelectTrigger>
      <SelectContent>
        {vacio !== undefined && <SelectItem id={prefijo}>{vacio}</SelectItem>}
        {opciones.map((opcion) => (
          <SelectItem key={opcion.id} id={prefijo + opcion.id}>{opcion.nombre}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Generador({ opciones }: { opciones: OpcionesReporte }) {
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
          <Filtro etiqueta={t("reportes.type")} valor={filtros.tipo}
            opciones={tipos.map((id) => ({ id, nombre: t(`reportes.${id}`) }))}
            cambiar={(tipo) => actualizar({ tipo: tipo as FiltrosReporte["tipo"], hito: "" })} />
          <Filtro etiqueta={t("modules.semester")} valor={filtros.semestre_id} opciones={opciones.semestres} vacio={t("reportes.allSemesters")}
            cambiar={(semestre_id) => actualizar({ semestre_id })} />
          <Filtro etiqueta={t("modules.teacher")} valor={filtros.docente_id} opciones={opciones.docentes}
            vacio={t(filtros.tipo === "docente" ? "reportes.selectTeacher" : "reportes.allTeachers")}
            cambiar={(docente_id) => actualizar({ docente_id })} />
          <Filtro etiqueta={t("modules.course")} valor={filtros.curso_id} opciones={opciones.cursos} vacio={t("reportes.allCourses")}
            cambiar={(curso_id) => actualizar({ curso_id })} />
          <Filtro etiqueta={t("reportes.section")} valor={filtros.seccion} vacio={t("reportes.allSections")}
            opciones={opciones.secciones.map((seccion) => ({ id: seccion, nombre: seccion }))}
            cambiar={(seccion) => actualizar({ seccion })} />
          {filtros.tipo === "pendientes" && (
            <Filtro etiqueta={t("reportes.milestone")} valor={filtros.hito} vacio={t("reportes.allMilestones")}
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
      {data && <Generador opciones={data} />}
    </div>
  );
}
