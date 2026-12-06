"use client";

import { nombresReporte } from "@/lib/academic-labels";

import { useCallback, useEffect, useState } from "react";
import { RequestError } from "@/components/common/request-error";
import { Button } from "@/components/tailgrids/core/button";
import { Card } from "@/components/tailgrids/core/card";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRoot,
  TableRow,
} from "@/components/tailgrids/core/table";
import { useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { useSubmission } from "@/hooks/use-submission";
import { apiDescargarReporte, apiVistaReporte, type FiltrosReporte, type VistaReporte } from "@/lib/api";

const foco = "focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500";

function TablaReporte({ datos, titulo }: { datos: VistaReporte; titulo: string }) {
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
              <TableHead key={clave} scope="col">
                {tituloColumna}
              </TableHead>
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
  onStatus: (mensaje: string) => void;
}) {
  const titulo = nombresReporte[filtros.tipo];
  const [pagina, setPagina] = useState(1);
  const cargar = useCallback(
    (signal: AbortSignal) => apiVistaReporte(filtros, pagina, signal),
    [filtros, pagina],
  );
  const { data, loading, error, reload } = useInstitutionalQuery(["report-preview", filtros, pagina], cargar);
  const descarga = useSubmission();
  const datos = data;

  useEffect(() => {
    if (loading && !datos) onStatus("Generando vista previa…");
    else if (error) onStatus("");
    else if (datos?.total) onStatus(`${titulo}. ${datos.total} resultados. Página ${datos.pagina}.`);
    else if (datos) onStatus("No hay resultados para los filtros seleccionados.");
  }, [datos, error, loading, onStatus, titulo]);

  if (!datos) {
    return error && !loading ? <RequestError error={error} onRetry={reload} />
      : <ContentSkeleton />;
  }

  const inicio = (datos.pagina - 1) * datos.por_pagina;
  const anteriorDisponible = !loading && pagina > 1;
  const siguienteDisponible = !loading && !error && inicio + datos.por_pagina < datos.total;
  return (
    <section aria-labelledby="resultado-reporte" aria-busy={loading} className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="resultado-reporte" className="text-lg font-semibold text-text-primary">{titulo}</h2>
        {datos.total > 0 && (
          <div className="flex flex-wrap gap-2">
            <Button appearance="outline" isDisabled={descarga.pending} className={foco}
              onPress={() => void descarga.run(() => apiDescargarReporte(filtros, "xlsx"))}>
              Descargar Excel
            </Button>
            {filtros.tipo === "docente" && (
              <Button appearance="outline" isDisabled={descarga.pending} className={foco}
                onPress={() => void descarga.run(() => apiDescargarReporte(filtros, "pdf"))}>
                Descargar PDF
              </Button>
            )}
          </div>
        )}
      </div>
      {error && <RequestError error={error} onRetry={reload} pending={loading} stale />}
      {descarga.error && <p role="alert" className="text-sm text-badge-warning-text">{descarga.error}</p>}
      {descarga.pending && <p role="status" className="text-sm text-text-secondary">Preparando descarga…</p>}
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
          <TablaReporte datos={datos} titulo={titulo} />
        </>
      ) : (
        <p className="py-3 text-sm text-text-secondary">
          {datos.total ? "Esta página ya no tiene resultados. Vuelve a la página anterior." : "No hay resultados para los filtros seleccionados."}
        </p>
      )}
      {(datos.pagina > 1 || pagina > 1 || datos.total > datos.por_pagina) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="text-sm text-text-secondary">
            {datos.filas.length
              ? `Filas ${inicio + 1} a ${inicio + datos.filas.length} de ${datos.total}`
              : `Página ${datos.pagina}`}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button appearance="outline" aria-disabled={!anteriorDisponible} className={foco}
              onPress={() => { if (anteriorDisponible) setPagina(pagina - 1); }}>Anterior</Button>
            <Button appearance="outline" aria-disabled={!siguienteDisponible} className={foco}
              onPress={() => { if (siguienteDisponible) setPagina(pagina + 1); }}>Siguiente</Button>
          </div>
        </div>
      )}
    </section>
  );
}
