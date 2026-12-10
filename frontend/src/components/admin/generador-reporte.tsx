"use client";

import { nombresHito, nombresReporte } from "@/lib/academic-labels";

import { useCallback, useState } from "react";
import { FiltroReporte } from "./filtro-reporte";
import { ResultadoReporte } from "./resultado-reporte";
import { PendingButton } from "@/components/common/pending-button";
import type { FiltrosReporte, OpcionesReporte } from "@/lib/api";

const tipos = ["avance", "docente", "pendientes"] as const;
const hitos = ["inicio", "seguimiento", "cierre"] as const;

interface GeneradorReporteProps {
  opciones: OpcionesReporte;
}

export function GeneradorReporte({ opciones }: GeneradorReporteProps) {
  const [filtros, setFiltros] = useState<FiltrosReporte>({
    tipo: "avance",
    semestre_id: String(opciones.semestres.find((s) => s.activo)?.id ?? ""),
    curso_id: "", docente_id: "", seccion: "", hito: "",
  });
  const [generado, setGenerado] = useState<{ id: number; filtros: FiltrosReporte } | null>(null);
  const [anuncio, setAnuncio] = useState("");
  const [generando, setGenerando] = useState(false);
  const necesitaDocente = filtros.tipo === "docente" && !filtros.docente_id;

  const informarResultado = useCallback((mensaje: string, generandoVista = false) => {
    setAnuncio(mensaje);
    setGenerando(generandoVista);
  }, []);

  function actualizar(cambios: Partial<FiltrosReporte>) {
    setFiltros((actuales) => ({ ...actuales, ...cambios }));
    if (generado) setAnuncio("Filtros actualizados. Genera un reporte para ver los resultados.");
    setGenerado(null);
    setGenerando(false);
  }

  return (
    <>
      <p role="status" aria-atomic="true" className="sr-only">{anuncio}</p>
      <form
        className="space-y-5 rounded-xl border-[0.5px] border-card-border bg-card-background p-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (necesitaDocente || generando) return;
          setGenerando(true);
          setGenerado((actual) => ({ id: (actual?.id ?? 0) + 1, filtros }));
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <FiltroReporte etiqueta="Tipo de reporte" valor={filtros.tipo}
            opciones={tipos.map((id) => ({ id, nombre: nombresReporte[id] }))}
            cambiar={(tipo) => actualizar({ tipo: tipo as FiltrosReporte["tipo"], hito: "" })} />
          <FiltroReporte etiqueta="Semestre" valor={filtros.semestre_id} opciones={opciones.semestres} vacio="Todos los semestres"
            cambiar={(semestre_id) => actualizar({ semestre_id })} />
          <FiltroReporte etiqueta="Docente" valor={filtros.docente_id} opciones={opciones.docentes}
            vacio={filtros.tipo === "docente" ? "Selecciona un docente" : "Todos los docentes"}
            cambiar={(docente_id) => actualizar({ docente_id })} />
          <FiltroReporte etiqueta="Curso" valor={filtros.curso_id} opciones={opciones.cursos} vacio="Todos los cursos"
            cambiar={(curso_id) => actualizar({ curso_id })} />
          <FiltroReporte etiqueta="Sección" valor={filtros.seccion} vacio="Todas las secciones"
            opciones={opciones.secciones.map((seccion) => ({ id: seccion, nombre: seccion }))}
            cambiar={(seccion) => actualizar({ seccion })} />
          {filtros.tipo === "pendientes" && (
            <FiltroReporte etiqueta="Hito" valor={filtros.hito} vacio="Todos los hitos"
              opciones={hitos.map((id) => ({ id, nombre: nombresHito[id] }))}
              cambiar={(hito) => actualizar({ hito })} />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <PendingButton type="submit" isDisabled={necesitaDocente} isPending={generando} pendingLabel="Generando reporte…"
            className="focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500">
            Generar reporte
          </PendingButton>
          {necesitaDocente && <p className="text-sm text-text-secondary">Selecciona un docente para generar su ficha.</p>}
        </div>
      </form>
      {generado && (
        <ResultadoReporte key={generado.id} filtros={generado.filtros} onStatus={informarResultado} />
      )}
    </>
  );
}
