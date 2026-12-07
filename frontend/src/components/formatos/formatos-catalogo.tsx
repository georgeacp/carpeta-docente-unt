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
import { useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { apiFetchFormatos, FormatoDescargable } from "@/lib/api";
import { formatFileSize } from "@/utils/format-file-size";

const searchInputClass =
  "min-h-11 w-full rounded-lg border border-input-border bg-input-background px-3 py-2 text-base text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:text-sm";

export function FormatosCatalogo() {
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
    <div className="mt-6 space-y-5 px-4 lg:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl leading-8 font-medium tracking-[-0.2px] text-text-primary sm:text-[28px]">
            Formatos
          </h1>
          <p className="mt-1 text-sm leading-5 text-text-secondary">
            Consulta y descarga los formatos oficiales de referencia para tu carpeta docente.
          </p>
        </div>
        <Button appearance="outline" onPress={reload} isDisabled={loading}>
          Actualizar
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
        <Card className="space-y-5">
          <CardHeader>
            <CardTitle>
              Catálogo de formatos descargables ({visibles.length})
            </CardTitle>
          </CardHeader>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="min-w-0 space-y-1 text-sm text-text-secondary">
              Buscar
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por título, archivo o ítem…"
                className={searchInputClass}
              />
            </label>

            <SelectField
              id="filtro-formato-item"
              label="Ítem documental"
              value={filtroItem}
              onChange={setFiltroItem}
              labelClassName="font-normal text-text-secondary"
              options={[
                { id: "all", nombre: "Todos los ítems" },
                ...(tieneGenerales
                  ? [{ id: "general", nombre: "Formatos generales (sin ítem)" }]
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
                  Limpiar filtros
                </Button>
              </div>
            )}
          </div>

          {visibles.length === 0 ? (
            <div className="rounded-xl border border-card-border bg-background-gray-primary p-6 text-center text-sm text-text-secondary">
              {formatos.length === 0
                ? "No hay formatos registrados."
                : "No hay formatos que coincidan con los filtros."}
            </div>
          ) : (
            <TableRoot>
              <TableHeader>
                <TableRow>
                  <TableHead>Formato</TableHead>
                  <TableHead className="hidden md:table-cell">
                    Ítem asociado
                  </TableHead>
                  <TableHead className="hidden sm:table-cell">
                    Archivo
                  </TableHead>
                  <TableHead className="hidden sm:table-cell">
                    Tamaño
                  </TableHead>
                  <TableHead className="text-right">
                    Acciones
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
                          <Badge color="gray" size="sm" className="px-2.5">
                            {fmt.extension.toUpperCase()}
                          </Badge>
                          {fmt.archivo_vacio && (
                            <Badge color="warning" size="sm" className="px-2.5">
                              Archivo en blanco (0 B)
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
                    <TableCell className="hidden text-text-secondary md:table-cell">
                      {fmt.plantilla_nombre ?? "Formato general"}
                    </TableCell>
                    <TableCell className="hidden max-w-60 truncate text-xs text-text-secondary sm:table-cell">
                      {fmt.nombre_archivo}
                    </TableCell>
                    <TableCell className="hidden text-xs tabular-nums text-text-secondary sm:table-cell">
                      {formatFileSize(fmt.tamano_mb)}
                    </TableCell>
                    <TableCell className="text-right">
                      <AccionesDocumento
                        nombre={fmt.nombre_archivo}
                        origen={{ tipo: "formato", id: fmt.id }}
                        revision={fmt.fecha_actualizacion}
                        archivoVacio={fmt.archivo_vacio}
                        previsualizable={fmt.previsualizable}
                        compact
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
