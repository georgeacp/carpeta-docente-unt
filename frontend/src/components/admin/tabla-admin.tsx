"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type ColumnDef, type SortingState,
} from "@tanstack/react-table";
import { ArrowLeft, ArrowRight } from "@tailgrids/icons";
import { TableBody, TableCell, TableHead, TableHeader, TableRoot, TableRow } from "@/components/tailgrids/core/table";
import { ArrowDownIcon, ArrowUpIcon } from "@/utils/icon";
import { cn } from "@/utils/cn";

const POR_PAGINA = 10;
const comparador = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
const foco = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500";

export type ColumnaAdmin<T> = {
  id: string;
  titulo: string;
  valor?: (fila: T) => string | number | boolean | undefined;
  clase?: string;
};

export function EncabezadoTabla({ titulo, clase, orden, invertir, proximo }: {
  titulo: string;
  clase?: string;
  orden?: "asc" | "desc" | false;
  invertir?: () => void;
  proximo?: "asc" | "desc" | false;
}) {
  const Icono = orden === "desc" ? ArrowDownIcon : ArrowUpIcon;
  return (
    <TableHead scope="col" className={clase} aria-sort={orden ? orden === "asc" ? "ascending" : "descending" : undefined}>
      {invertir ? (
        <button type="button" onClick={invertir}
          aria-label={`${titulo}: ordenar ${proximo === "desc" ? "descendente" : "ascendente"}`}
          className={`inline-flex min-h-8 items-center gap-1.5 rounded-sm whitespace-nowrap hover:text-text-primary ${foco}`}>
          {titulo}
          <Icono aria-hidden="true" className={cn("size-3.5 shrink-0", orden ? "text-text-primary" : "text-text-tertiary")} />
        </button>
      ) : titulo}
    </TableHead>
  );
}

export function PaginacionTabla({ pagina, porPagina, total, cantidad, cambiar, ocupado = false }: {
  pagina: number;
  porPagina: number;
  total: number;
  cantidad: number;
  cambiar: (pagina: number) => void;
  ocupado?: boolean;
}) {
  const ultima = Math.max(1, Math.ceil(total / porPagina));
  if (ultima === 1 && pagina === 1) return null;
  const paginas = ultima <= 5 ? Array.from({ length: ultima }, (_, i) => i + 1)
    : [...new Set([1, pagina - 1, pagina, pagina + 1, ultima])].filter((n) => n > 0 && n <= ultima);
  const desde = (pagina - 1) * porPagina + 1;
  const botonPaginacion =
    `inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-sm transition-colors disabled:cursor-not-allowed ${foco}`;
  const botonFlecha =
    `${botonPaginacion} bg-background-gray-secondary_alt text-text-primary hover:bg-background-gray-tertiary disabled:bg-background-gray-secondary_alt/60 disabled:text-text-tertiary`;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-card-border px-4 py-3.5 sm:px-6">
      <nav aria-label="Paginación de la tabla" className="flex min-w-0 flex-wrap items-center gap-1.5 sm:flex-nowrap">
        <button
          type="button"
          aria-label="Página anterior"
          disabled={ocupado || pagina <= 1}
          onClick={() => cambiar(pagina - 1)}
          className={botonFlecha}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </button>
        {paginas.map((n, i) => (
          <span key={n} className="inline-flex items-center gap-1.5">
            {i > 0 && n > paginas[i - 1] + 1 && (
              <span aria-hidden="true" className="inline-flex size-9 items-center justify-center text-sm text-text-tertiary">
                …
              </span>
            )}
            <button
              type="button"
              aria-label={`Página ${n}`}
              aria-current={n === pagina ? "page" : undefined}
              disabled={ocupado}
              onClick={() => cambiar(n)}
              className={cn(
                botonPaginacion,
                "tabular-nums",
                n === pagina
                  ? "bg-background-gray-secondary_alt font-medium text-text-primary"
                  : "bg-transparent font-normal text-text-secondary hover:bg-background-gray-secondary_alt/50 hover:text-text-primary",
              )}
            >
              {n}
            </button>
          </span>
        ))}
        <button
          type="button"
          aria-label="Página siguiente"
          disabled={ocupado || pagina >= ultima}
          onClick={() => cambiar(pagina + 1)}
          className={botonFlecha}
        >
          <ArrowRight className="size-4" aria-hidden="true" />
        </button>
      </nav>
      <p role="status" className="text-xs tabular-nums text-text-secondary sm:text-sm">
        {cantidad ? `${desde} a ${desde + cantidad - 1} de ${total}` : `Página ${pagina} de ${ultima}`}
      </p>
    </div>
  );
}

export function TablaAdmin<T>({ titulo, datos, columnas, inicial, clase, vacio, fila }: {
  titulo: string;
  datos: T[];
  columnas: ColumnaAdmin<T>[];
  inicial: SortingState;
  clase?: string;
  vacio?: string;
  fila: (item: T) => ReactNode;
}) {
  const [sorting, setSorting] = useState(inicial);
  const [pagina, setPagina] = useState(0);
  const pageIndex = Math.min(pagina, Math.max(0, Math.ceil(datos.length / POR_PAGINA) - 1));
  const def = useMemo<ColumnDef<T>[]>(() => columnas.map((columna) => ({
    id: columna.id,
    accessorFn: columna.valor,
    enableSorting: Boolean(columna.valor),
    sortDescFirst: false,
    sortUndefined: "last",
    sortingFn: (a, b, id) => {
      const primero = a.getValue(id);
      const segundo = b.getValue(id);
      if (typeof primero === "number" && typeof segundo === "number") return primero - segundo;
      return comparador.compare(String(primero), String(segundo));
    },
  })), [columnas]);
  const tabla = useReactTable({
    data: datos, columns: def,
    state: { sorting, pagination: { pageIndex, pageSize: POR_PAGINA } },
    onSortingChange: (orden) => { setSorting(orden); setPagina(0); },
    enableMultiSort: false, enableSortingRemoval: false, autoResetPageIndex: false,
    getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(),
  });
  const filas = tabla.getRowModel().rows;
  return (
    <div className="min-w-0">
      <TableRoot className={cn("w-full", clase)} containerClassName={`max-w-full ${foco}`}
        containerProps={{ role: "region", "aria-label": titulo, tabIndex: 0 }}>
        <caption className="sr-only">{titulo}</caption>
        <TableHeader>
          <TableRow>
            {columnas.map((columna) => {
              const control = tabla.getColumn(columna.id);
              const orden = sorting[0]?.id === columna.id && control?.getIsSorted();
              const proximo = control?.getNextSortingOrder();
              return <EncabezadoTabla key={columna.id} titulo={columna.titulo} clase={columna.clase}
                orden={orden} proximo={proximo}
                invertir={control?.getCanSort() ? () => tabla.setSorting([{ id: columna.id, desc: proximo === "desc" }]) : undefined} />;
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {filas.length ? filas.map((r) => fila(r.original)) : (
            <TableRow data-empty="true"><TableCell colSpan={columnas.length} className="py-6 text-center text-text-secondary">{vacio}</TableCell></TableRow>
          )}
        </TableBody>
      </TableRoot>
      <PaginacionTabla pagina={pageIndex + 1} porPagina={POR_PAGINA} total={datos.length} cantidad={filas.length} cambiar={(n) => setPagina(n - 1)} />
    </div>
  );
}
