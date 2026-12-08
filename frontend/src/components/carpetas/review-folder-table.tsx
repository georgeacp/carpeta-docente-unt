"use client";

import Link from "next/link";
import { Eye } from "@tailgrids/icons";
import { CarpetaSummary } from "@/lib/api";
import { FolderStatus } from "./folder-status";
import { Progress } from "@/components/tailgrids/core/progress";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRoot,
  TableRow,
} from "@/components/tailgrids/core/table";

export function ReviewFolderTable({
  carpetas,
}: {
  carpetas: CarpetaSummary[];
}) {
  return (
    <TableRoot
      className="min-w-180"
      containerProps={{ tabIndex: 0, role: "region", "aria-label": "Tabla de seguimiento de carpetas" }}
      containerClassName="focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500"
    >
      <TableHeader>
        <TableRow>
          <TableHead>Curso</TableHead>
          <TableHead>Docente responsable</TableHead>
          <TableHead>Avance documental</TableHead>
          <TableHead>Estado</TableHead>
          <TableHead className="text-right">
            Acciones
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {carpetas.map((c) => (
          <TableRow key={c.id}>
            <TableCell className="max-w-72 whitespace-normal wrap-anywhere py-4">
              <p className="font-medium leading-5 text-text-primary">
                {c.curso.nombre}
              </p>
              <p className="mt-1 text-xs leading-4 text-text-tertiary">
                {c.curso.codigo} · Sección {c.seccion} ·{" "}
                {c.semestre.nombre}
              </p>
            </TableCell>
            <TableCell className="max-w-56 whitespace-normal wrap-anywhere">
              <p className="font-medium text-text-primary">
                {c.docente.nombre}
              </p>
              <p className="mt-0.5 break-all text-xs text-text-tertiary">
                {c.docente.email}
              </p>
            </TableCell>
            <TableCell className="min-w-44">
              <div className="mb-1.5 flex items-center justify-between gap-4 text-xs tabular-nums text-text-secondary">
                <span>
                  {c.metricas.completadas_obligatorias}/
                  {c.metricas.total_obligatorias}
                </span>
                <span className="font-medium text-text-primary">
                  {c.metricas.porcentaje_avance}%
                </span>
              </div>
              <p className="mb-2 text-xs tabular-nums text-text-secondary">
                Aprobación documental: {c.metricas.porcentaje_aprobacion}%
              </p>
              <Progress
                progress={c.metricas.porcentaje_avance}
                className="max-w-full"
              />
              <p className="mt-2 text-xs leading-4 tabular-nums text-text-tertiary">
                {`${c.metricas.aprobadas} aprobados · ${c.metricas.entregadas} cargados sin dictamen`}
              </p>
              {c.metricas.observadas > 0 && (
                <p className="mt-0.5 text-xs leading-4 tabular-nums text-badge-warning-text">
                  {`${c.metricas.observadas} con observaciones`}
                </p>
              )}
            </TableCell>
            <TableCell>
              <FolderStatus carpeta={c} />
              {c.seguimiento && c.seguimiento.hitos_vencidos_sin_presentacion > 0 && (
                <p className="mt-2 text-xs tabular-nums text-badge-warning-text">
                  Hitos vencidos sin presentación: {c.seguimiento.hitos_vencidos_sin_presentacion}
                </p>
              )}
              {c.seguimiento && c.seguimiento.entregas_tardias > 0 && (
                <p className="mt-1 text-xs tabular-nums text-text-secondary">
                  Entregas fuera de plazo: {c.seguimiento.entregas_tardias}
                </p>
              )}
            </TableCell>
            <TableCell className="text-right">
              <Link
                href={`/revisor/carpeta/${c.id}`}
                aria-label={`Ver carpeta de ${c.curso.nombre}, sección ${c.seccion}, ${c.docente.nombre}`}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium whitespace-nowrap text-brand-600 transition-colors hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-brand-500"
              >
                <Eye size={18} aria-hidden="true" focusable="false" />
                <span>Ver carpeta</span>
              </Link>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </TableRoot>
  );
}
