"use client";

import Link from "next/link";
import { useState } from "react";
import { PenToSquare, Trash1 } from "@tailgrids/icons";
import { DeleteFormatoDialog, FormatoFormDialog } from "@/components/admin/formatos";
import { TablaAdmin } from "@/components/admin/tabla-admin";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { RequestError } from "@/components/common/request-error";
import { TableActionGroup, TableIconAction } from "@/components/common/table-actions";
import { Card } from "@/components/tailgrids/core/card";
import { TableCell, TableRow } from "@/components/tailgrids/core/table";
import { useInstitutionalInvalidation, useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { apiFetchCatalogoAdmin, apiFetchFormatos, type FormatoDescargable } from "@/lib/api";

export function FormatosSinVincular() {
  const formatos = useInstitutionalQuery(["formatos"], (signal) => apiFetchFormatos(undefined, signal));
  const catalogo = useInstitutionalQuery(["admin-catalog"], apiFetchCatalogoAdmin);
  const invalidate = useInstitutionalInvalidation();
  const [editando, setEditando] = useState<FormatoDescargable | null>(null);
  const [eliminando, setEliminando] = useState<FormatoDescargable | null>(null);
  const semestres = new Map(catalogo.data?.semestres.map(({ id, nombre }) => [id, nombre]));
  const idsPlantillasAnteriores = new Set(catalogo.data?.plantillas
    .filter(({ es_oficial }) => es_oficial === false)
    .map(({ id }) => id));
  const plantillaOptions = catalogo.data?.plantillas.map(({ id, nombre, semestre_id }) => ({
    id,
    nombre: `${nombre} (${semestres.get(semestre_id ?? 0) ?? "catálogo anterior"})`,
  }));
  const actualizar = () => invalidate("formatos", "items-documentales");

  return (
    <div className="mt-6 space-y-5 px-4 lg:px-6">
      <header className="space-y-1">
        <Link href="/admin/plantillas" className="text-sm text-text-primary underline">Ítems documentales</Link>
        <h1 className="text-2xl font-medium text-text-primary">Formatos sin vincular</h1>
        <p className="text-sm text-text-secondary">Edita, vincula o elimina los formatos sin ítem documental o vinculados al catálogo anterior.</p>
      </header>
      {formatos.error && <RequestError error={formatos.error} onRetry={formatos.reload} pending={formatos.loading} stale={!!formatos.data} />}
      {catalogo.error && <RequestError error={catalogo.error} onRetry={catalogo.reload} pending={catalogo.loading} stale={!!catalogo.data} />}
      {formatos.loading && !formatos.data && <ContentSkeleton layout="table" />}
      {formatos.data && (
        <Card className="p-3 sm:p-5">
          <TablaAdmin
            titulo="Formatos sin vincular"
            datos={formatos.data.filter(({ plantilla_id }) => plantilla_id === null || idsPlantillasAnteriores.has(plantilla_id))}
            inicial={[{ id: "titulo", desc: false }]}
            columnas={[
              { id: "titulo", titulo: "Formato", valor: (formato) => formato.titulo },
              { id: "archivo", titulo: "Archivo", valor: (formato) => formato.nombre_archivo },
              { id: "acciones", titulo: "Acciones", clase: "text-right" },
            ]}
            vacio="No hay formatos sin vincular ni del catálogo anterior."
            fila={(formato) => (
              <TableRow key={formato.id}>
                <TableCell>{formato.titulo}</TableCell>
                <TableCell className="wrap-break-word">{formato.nombre_archivo}</TableCell>
                <TableCell className="text-right">
                  <TableActionGroup>
                    <TableIconAction label={`Editar ${formato.titulo}`} icon={<PenToSquare size={18} aria-hidden="true" />}
                      onClick={() => setEditando(formato)} />
                    <TableIconAction label={`Eliminar ${formato.titulo}`} icon={<Trash1 size={18} aria-hidden="true" />}
                      tone="danger" onClick={() => setEliminando(formato)} />
                  </TableActionGroup>
                </TableCell>
              </TableRow>
            )}
          />
        </Card>
      )}
      {editando && (
        <FormatoFormDialog isOpen initial={editando} plantillaOptions={plantillaOptions}
          onOpenChange={(open) => { if (!open) setEditando(null); }}
          onSaved={() => { setEditando((actual) => actual === editando ? null : actual); actualizar(); }} />
      )}
      {eliminando && (
        <DeleteFormatoDialog formato={eliminando}
          onOpenChange={(open) => { if (!open) setEliminando(null); }}
          onDeleted={() => { setEliminando((actual) => actual === eliminando ? null : actual); actualizar(); }} />
      )}
    </div>
  );
}
