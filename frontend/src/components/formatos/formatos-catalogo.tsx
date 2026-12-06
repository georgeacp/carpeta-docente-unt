"use client";

import { useState } from "react";
import { AccionesDocumento } from "@/components/carpetas/visor-documento";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { RequestError } from "@/components/common/request-error";
import { SelectField } from "@/components/common/select-field";
import { Badge } from "@/components/tailgrids/core/badge";
import { Button } from "@/components/tailgrids/core/button";
import { Card, CardHeader, CardTitle } from "@/components/tailgrids/core/card";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRoot,
  TableRow,
} from "@/components/tailgrids/core/table";
import { useI18n } from "@/context/i18n-context";
import { useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { apiFetchFormatos, FormatoDescargable } from "@/lib/api";
import { formatFileSize } from "@/utils/format-file-size";

const searchInputClass =
  "min-h-11 w-full rounded-lg border border-input-border bg-input-background px-3 py-2 text-base text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:text-sm";

export function FormatosCatalogo() {
  const { t } = useI18n();
  const [busqueda, setBusqueda] = useState("");
  const [filtroItem, setFiltroItem] = useState<string>("all");

  const { data, error, loading, reload } = useInstitutionalQuery<
    FormatoDescargable[]
  >(["formatos"], (signal) => apiFetchFormatos(undefined, signal), 60_000);

  const formatos = data ?? [];

  const plantillasDisponibles = [
    ...new Map(
      formatos
        .filter((f) => f.plantilla_id !== null && f.plantilla_nombre)
        .map((f) => [f.plantilla_id as number, f.plantilla_nombre as string]),
    ).entries(),
  ].sort((a, b) => a[1].localeCompare(b[1], "es"));

  const tieneGenerales = formatos.some((f) => f.plantilla_id === null);

  const query = busqueda.trim().toLowerCase();
  const visibles = formatos.filter((f) => {
    if (filtroItem === "general" && f.plantilla_id !== null) return false;
    if (
      filtroItem !== "all" &&
      filtroItem !== "general" &&
      String(f.plantilla_id ?? "") !== filtroItem
    ) {
      return false;
    }
    if (!query) return true;
    const texto = [
      f.titulo,
      f.descripcion ?? "",
      f.nombre_archivo,
      f.plantilla_nombre ?? "",
      f.extension,
    ]
      .join(" ")
      .toLowerCase();
    return texto.includes(query);
  });

  const hayFiltros = busqueda.trim().length > 0 || filtroItem !== "all";

  return (
    <div className="space-y-6 px-4 py-7 sm:px-7 lg:px-10 lg:py-9">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">
            {t("modules.formatos")}
          </h1>
          <p className="mt-2 text-sm text-text-secondary">
            {t("formatos.catalogHint")}
          </p>
        </div>
        <Button appearance="outline" onPress={reload} isDisabled={loading}>
          {t("modules.refresh")}
        </Button>
      </header>

      {error && (
        <RequestError
          error={error}
          onRetry={reload}
          pending={loading}
          stale={data !== undefined}
        />
      )}

      {error && data === undefined ? null : loading && data === undefined ? (
        <ContentSkeleton layout="table" />
      ) : (
        <Card className="space-y-4">
          <CardHeader>
            <CardTitle>
              {t("formatos.tableTitle")} ({visibles.length})
            </CardTitle>
          </CardHeader>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="min-w-0 space-y-1 text-sm text-text-secondary">
              {t("modules.search")}
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder={t("formatos.searchPlaceholder")}
                className={searchInputClass}
              />
            </label>

            <SelectField
              id="filtro-formato-item"
              label={t("formatos.filterLabel")}
              value={filtroItem}
              onChange={setFiltroItem}
              labelClassName="font-normal text-text-secondary"
              options={[
                { id: "all", nombre: t("formatos.filterAll") },
                ...(tieneGenerales
                  ? [{ id: "general", nombre: t("formatos.filterGeneral") }]
                  : []),
                ...plantillasDisponibles.map(([id, nombre]) => ({
                  id: String(id),
                  nombre,
                })),
              ]}
            />

            {hayFiltros && (
              <div className="flex items-end">
                <Button
                  appearance="ghost"
                  className="min-h-11"
                  onPress={() => {
                    setBusqueda("");
                    setFiltroItem("all");
                  }}
                >
                  {t("modules.clear")}
                </Button>
              </div>
            )}
          </div>

          {visibles.length === 0 ? (
            <div className="rounded-xl border border-card-border bg-background-gray-primary p-6 text-center text-sm text-text-secondary">
              {formatos.length === 0
                ? t("formatos.emptyCatalog")
                : t("formatos.emptyFiltered")}
            </div>
          ) : (
            <TableRoot>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("formatos.colTitle")}</TableHead>
                  <TableHead className="hidden md:table-cell">
                    {t("formatos.colItem")}
                  </TableHead>
                  <TableHead className="hidden sm:table-cell">
                    {t("formatos.colFile")}
                  </TableHead>
                  <TableHead className="hidden sm:table-cell">
                    {t("formatos.colSize")}
                  </TableHead>
                  <TableHead className="text-right">
                    {t("formatos.colActions")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibles.map((fmt) => (
                  <TableRow key={fmt.id}>
                    <TableCell>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-text-primary">
                            {fmt.titulo}
                          </span>
                          <Badge color="gray" size="sm">
                            {fmt.extension.toUpperCase()}
                          </Badge>
                          {fmt.archivo_vacio && (
                            <Badge color="warning" size="sm">
                              {t("formatos.blankBadge")}
                            </Badge>
                          )}
                        </div>
                        {fmt.descripcion && (
                          <p className="text-xs font-normal text-text-tertiary">
                            {fmt.descripcion}
                          </p>
                        )}
                        <p className="text-xs font-normal text-text-tertiary sm:hidden">
                          {fmt.nombre_archivo} · {formatFileSize(fmt.tamano_mb)}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="hidden text-sm font-normal text-text-secondary md:table-cell">
                      {fmt.plantilla_nombre ?? t("formatos.generalItem")}
                    </TableCell>
                    <TableCell className="hidden max-w-60 truncate text-xs font-normal text-text-secondary sm:table-cell">
                      {fmt.nombre_archivo}
                    </TableCell>
                    <TableCell className="hidden text-xs font-normal text-text-secondary sm:table-cell">
                      {formatFileSize(fmt.tamano_mb)}
                    </TableCell>
                    <TableCell className="text-right">
                      <AccionesDocumento
                        nombre={fmt.nombre_archivo}
                        origen={{ tipo: "formato", id: fmt.id }}
                        revision={fmt.fecha_actualizacion}
                        archivoVacio={fmt.archivo_vacio}
                        previsualizable={fmt.previsualizable}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </TableRoot>
          )}
        </Card>
      )}
    </div>
  );
}
