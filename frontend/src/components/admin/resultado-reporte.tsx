"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RequestError } from "@/components/common/request-error";
import { Button } from "@/components/tailgrids/core/button";
import { useI18n } from "@/context/i18n-context";
import { useRemoteData } from "@/hooks/use-remote-data";
import { useSubmission } from "@/hooks/use-submission";
import { apiDescargarReporte, apiVistaReporte, type FiltrosReporte, type VistaReporte } from "@/lib/api";

const foco = "focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500";

function TablaReporte({ datos, titulo }: { datos: VistaReporte; titulo: string }) {
  const { t } = useI18n();
  return (
    <div role="region" aria-label={t("reportes.rows")} tabIndex={0}
      className="max-w-full overflow-x-auto rounded-lg border border-card-border focus-visible:outline-2 focus-visible:outline-brand-500">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{titulo}</caption>
        <thead className="bg-background-gray-primary text-text-primary">
          <tr>
            {datos.columnas.map(([clave, titulo]) => (
              <th key={clave} scope="col" className="px-3 py-3 font-semibold">{titulo}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-card-border">
          {datos.filas.map((fila, indice) => (
            <tr key={indice} className="align-top text-text-secondary">
              {datos.columnas.map(([clave]) => (
                <td key={clave} className="min-w-24 max-w-64 whitespace-pre-line break-words px-3 py-3 tabular-nums">
                  {fila[clave] === "" ? "—" : fila[clave]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ResultadoReporte({
  filtros,
  onStatus,
}: {
  filtros: FiltrosReporte;
  onStatus: (mensaje: string) => void;
}) {
  const { t } = useI18n();
  const titulo = t(`reportes.${filtros.tipo}`);
  const [pagina, setPagina] = useState(1);
  const resumenInicial = useRef<Pick<VistaReporte, "resumen" | "total"> | null>(null);
  const cargar = useCallback(async (signal: AbortSignal): Promise<VistaReporte> => {
    const previo = resumenInicial.current;
    const vista = await apiVistaReporte(filtros, pagina, signal, !previo);
    if (previo) return { ...vista, ...previo };
    const resumen = { resumen: vista.resumen ?? {}, total: vista.total ?? 0 };
    if (!signal.aborted) resumenInicial.current = resumen;
    return { ...vista, ...resumen };
  }, [filtros, pagina]);
  const { data, loading, error, reload } = useRemoteData(cargar);
  const descarga = useSubmission();
  const datos = data;

  useEffect(() => {
    if (loading) onStatus(t("reportes.loadingPreview"));
    else if (error) onStatus("");
    else if (datos?.total) onStatus(t("reportes.results", { title: titulo, total: datos.total, page: datos.pagina }));
    else if (datos) onStatus(t("reportes.noResults"));
  }, [datos, error, loading, onStatus, t, titulo]);

  if (!datos) {
    return error && !loading ? <RequestError error={error} onRetry={reload} />
      : <p className="py-3 text-sm text-text-secondary">{t("reportes.loadingPreview")}</p>;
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
              {t("reportes.downloadExcel")}
            </Button>
            {filtros.tipo === "docente" && (
              <Button appearance="outline" isDisabled={descarga.pending} className={foco}
                onPress={() => void descarga.run(() => apiDescargarReporte(filtros, "pdf"))}>
                {t("reportes.downloadPdf")}
              </Button>
            )}
          </div>
        )}
      </div>
      {error && <RequestError error={error} onRetry={reload} pending={loading} stale />}
      {descarga.error && <p role="alert" className="text-sm text-badge-warning-text">{descarga.error}</p>}
      {descarga.pending && <p role="status" className="text-sm text-text-secondary">{t("reportes.preparingDownload")}</p>}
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
          <p className="text-sm text-text-secondary sm:hidden">{t("reportes.scrollTable")}</p>
          <TablaReporte datos={datos} titulo={titulo} />
        </>
      ) : (
        <p className="py-3 text-sm text-text-secondary">
          {t(datos.total ? "reportes.emptyPage" : "reportes.noResults")}
        </p>
      )}
      {(datos.pagina > 1 || pagina > 1 || datos.total > datos.por_pagina) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="text-sm text-text-secondary">
            {datos.filas.length
              ? t("reportes.rowRange", { first: inicio + 1, last: inicio + datos.filas.length, total: datos.total })
              : t("reportes.page", { page: datos.pagina })}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button appearance="outline" aria-disabled={!anteriorDisponible} className={foco}
              onPress={() => { if (anteriorDisponible) setPagina(pagina - 1); }}>{t("reportes.previous")}</Button>
            <Button appearance="outline" aria-disabled={!siguienteDisponible} className={foco}
              onPress={() => { if (siguienteDisponible) setPagina(pagina + 1); }}>{t("reportes.next")}</Button>
          </div>
        </div>
      )}
    </section>
  );
}
