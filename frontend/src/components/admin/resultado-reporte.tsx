"use client";

import { nombresReporte } from "@/lib/academic-labels";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RequestError } from "@/components/common/request-error";
import { PendingButton } from "@/components/common/pending-button";
import { Card } from "@/components/tailgrids/core/card";
import {
  TableBody,
  TableCell,
  TableHeader,
  TableRoot,
  TableRow,
} from "@/components/tailgrids/core/table";
import { useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { useSubmission } from "@/hooks/use-submission";
import { apiDescargarReporte, apiVistaReporte, type FiltrosReporte, type VistaReporte } from "@/lib/api";
import { EncabezadoTabla, PaginacionTabla } from "./tabla-admin";

const foco = "focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500";
const columnasOrdenables: Record<FiltrosReporte["tipo"], readonly string[]> = {
  avance: ["docente", "semestre", "curso", "avance", "tardias"],
  docente: ["semestre", "curso", "formato", "presentacion"],
  pendientes: ["docente", "semestre", "curso", "situacion", "fecha_limite", "presentacion"],
};

function TablaReporte({ datos, titulo, tipo, orden, direccion, ordenar }: {
  datos: VistaReporte;
  titulo: string;
  tipo: FiltrosReporte["tipo"];
  orden: string;
  direccion: "asc" | "desc";
  ordenar: (columna: string) => void;
}) {
  return (
    <Card className="p-4 sm:p-5">
      <TableRoot
        containerProps={{
          role: "region",
          "aria-label": "Filas del reporte",
          tabIndex: 0,
        }}
        containerClassName="max-w-full focus-visible:outline-2 focus-visible:outline-brand-500"
        className="w-full"
      >
        <caption className="sr-only">{titulo}</caption>
        <TableHeader>
          <TableRow>
            {datos.columnas.map(([clave, tituloColumna]) => (
              <EncabezadoTabla key={clave} titulo={tituloColumna} orden={orden === clave && direccion}
                proximo={orden === clave && direccion === "asc" ? "desc" : "asc"}
                invertir={columnasOrdenables[tipo].includes(clave) ? () => ordenar(clave) : undefined} />
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {datos.filas.map((fila, indice) => (
            <TableRow key={indice}>
              {datos.columnas.map(([clave]) => (
                <TableCell
                  key={clave}
                  className="min-w-24 max-w-64 align-top whitespace-pre-line break-words tabular-nums text-text-secondary"
                >
                  {fila[clave] === "" ? "—" : fila[clave]}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </TableRoot>
    </Card>
  );
}

export function ResultadoReporte({
  filtros,
  onStatus,
}: {
  filtros: FiltrosReporte;
  onStatus: (mensaje: string, generandoVista?: boolean) => void;
}) {
  const titulo = nombresReporte[filtros.tipo];
  const [pagina, setPagina] = useState(1);
  const [orden, setOrden] = useState<Pick<FiltrosReporte, "orden" | "direccion">>();
  const parametros = useMemo(() => ({ ...filtros, ...orden }), [filtros, orden]);
  const columna = orden?.orden ?? "semestre";
  const direccion = orden?.direccion ?? "desc";
  const cargar = useCallback(
    (signal: AbortSignal) => apiVistaReporte(parametros, pagina, signal),
    [parametros, pagina],
  );
  const { data, loading, error, reload } = useInstitutionalQuery(["report-preview", filtros.tipo, parametros, pagina], cargar, 30_000, true);
  const descarga = useSubmission();
  const [formatoDescarga, setFormatoDescarga] = useState<"xlsx" | "pdf" | null>(null);
  const descargar = (formato: "xlsx" | "pdf") => descarga.run(async () => {
    setFormatoDescarga(formato);
    await apiDescargarReporte(parametros, formato);
  });
  const preparandoExcel = descarga.pending && formatoDescarga === "xlsx";
  const preparandoPdf = descarga.pending && formatoDescarga === "pdf";
  const descargaDisponible = !loading && !error;
  const datos = data;

  useEffect(() => {
    if (loading) onStatus(datos ? "Actualizando vista previa…" : "Generando vista previa…", !datos);
    else if (error) onStatus("");
    else if (datos?.total) onStatus(`${titulo}. ${datos.total} resultados. Página ${datos.pagina}.`);
    else if (datos) onStatus("No hay resultados para los filtros seleccionados.");
  }, [datos, error, loading, onStatus, titulo]);

  if (!datos) {
    return error && !loading ? <RequestError error={error} onRetry={reload} />
      : <ContentSkeleton layout="report-result" />;
  }

  return (
    <section aria-labelledby="resultado-reporte" aria-busy={loading} className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="resultado-reporte" className="text-lg font-semibold text-text-primary">{titulo}</h2>
        {datos.total > 0 && (
          <div className="flex flex-wrap gap-2">
            <PendingButton
              appearance="outline"
              className={foco}
              isDisabled={preparandoPdf || !descargaDisponible}
              isPending={preparandoExcel}
              pendingLabel="Preparando Excel…"
              onPress={() => void descargar("xlsx")}
            >
              Descargar Excel
            </PendingButton>
            {filtros.tipo === "docente" && (
              <PendingButton
                appearance="outline"
                className={foco}
                isDisabled={preparandoExcel || !descargaDisponible}
                isPending={preparandoPdf}
                pendingLabel="Preparando PDF…"
                onPress={() => void descargar("pdf")}
              >
                Descargar PDF
              </PendingButton>
            )}
          </div>
        )}
      </div>
      {error && <RequestError error={error} onRetry={reload} pending={loading} stale />}
      {descarga.error && <p role="alert" className="text-sm text-badge-warning-text">{descarga.error}</p>}
      <dl className="flex flex-wrap gap-x-8 gap-y-4 border-y border-card-border py-4">
        {Object.entries(datos.resumen).map(([etiqueta, valor]) => (
          <div key={etiqueta}>
            <dt className="text-sm text-text-secondary">{etiqueta}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums text-text-primary">{valor}</dd>
          </div>
        ))}
      </dl>
      {datos.filas.length ? (
        <>
          <p className="text-sm text-text-secondary sm:hidden">Desliza la tabla para ver más columnas.</p>
          <TablaReporte datos={datos} titulo={titulo} tipo={filtros.tipo} orden={columna} direccion={direccion}
            ordenar={(clave) => {
              setOrden({ orden: clave, direccion: clave === columna && direccion === "asc" ? "desc" : "asc" });
              setPagina(1);
            }} />
        </>
      ) : (
        <p className="py-3 text-sm text-text-secondary">
          {datos.total ? "Esta página ya no tiene resultados. Vuelve a la página anterior." : "No hay resultados para los filtros seleccionados."}
        </p>
      )}
      <PaginacionTabla pagina={datos.pagina} porPagina={datos.por_pagina} total={datos.total}
        cantidad={datos.filas.length} cambiar={setPagina} ocupado={loading || Boolean(error)} />
    </section>
  );
}
