"use client";

import Link from "next/link";
import { useState } from "react";
import { PenToSquare, Trash1 } from "@tailgrids/icons";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { RequestError } from "@/components/common/request-error";
import { TableActionGroup, TableIconAction } from "@/components/common/table-actions";
import { Card } from "@/components/tailgrids/core/card";
import { TableCell, TableRow } from "@/components/tailgrids/core/table";
import { useInstitutionalInvalidation, useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { apiFetchCatalogoAdmin, apiFetchFormatos, type FormatoDescargable } from "@/lib/api";
import { DeleteFormatoDialog, FormatoFormDialog } from "./formatos";
import { TablaAdmin } from "./tabla-admin";

type Edicion = { tipo: "editar" | "eliminar"; formato: FormatoDescargable };

export function AdminFormatos() {
  const { data, loading, error, reload } = useInstitutionalQuery(
    ["formatos"], (signal) => apiFetchFormatos(undefined, signal), 60_000,
  );
  const catalogo = useInstitutionalQuery(["admin-catalog"], apiFetchCatalogoAdmin, 60_000);
  const invalidate = useInstitutionalInvalidation();
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const close = (open: boolean) => { if (!open) setEdicion(null); };
  const onSaved = () => {
    setEdicion((actual) => actual === edicion ? null : actual);
    invalidate("formatos", "items-documentales");
  };

  return (
    <div className="mt-6 space-y-5 px-4 lg:px-6">
      <header className="space-y-1">
        <Link href="/admin/plantillas" className="text-sm text-text-primary underline">Ítems documentales</Link>
        <h1 className="text-2xl font-medium text-text-primary">Formatos sin ítem</h1>
        <p className="text-sm text-text-secondary">Edita, vincula o elimina los formatos que no están asociados a un ítem documental.</p>
      </header>
      {error && <RequestError error={error} onRetry={reload} pending={loading} stale={!!data} />}
      {catalogo.error && <RequestError error={catalogo.error} onRetry={catalogo.reload} pending={catalogo.loading} stale={!!catalogo.data} />}
      {loading && !data && <ContentSkeleton layout="table" />}
      {data && (
        <Card>
          <TablaAdmin titulo="Formatos sin ítem" datos={data.filter((f) => f.plantilla_id === null)}
            inicial={[{ id: "titulo", desc: false }]}
            columnas={[
              { id: "titulo", titulo: "Formato", valor: (f) => f.titulo },
              { id: "archivo", titulo: "Archivo" },
              { id: "acciones", titulo: "Acciones" },
            ]}
            vacio="No hay formatos sin ítem."
            fila={(formato) => (
              <TableRow key={formato.id}>
                <TableCell>{formato.titulo}</TableCell>
                <TableCell className="wrap-break-word">{formato.nombre_archivo}</TableCell>
                <TableCell>
                  <TableActionGroup>
                    <TableIconAction label={`Editar ${formato.titulo}`} icon={<PenToSquare size={16} aria-hidden="true" />}
                      onClick={() => setEdicion({ tipo: "editar", formato })} />
                    <TableIconAction label={`Eliminar ${formato.titulo}`} icon={<Trash1 size={16} aria-hidden="true" />} tone="danger"
                      onClick={() => setEdicion({ tipo: "eliminar", formato })} />
                  </TableActionGroup>
                </TableCell>
              </TableRow>
            )}
          />
        </Card>
      )}
      {edicion?.tipo === "editar" && (
        <FormatoFormDialog isOpen initial={edicion.formato} onOpenChange={close} onSaved={onSaved}
          opciones={catalogo.data?.plantillas.map((p) => ({ id: p.id, nombre: p.nombre }))} />
      )}
      {edicion?.tipo === "eliminar" && (
        <DeleteFormatoDialog formato={edicion.formato} onOpenChange={close} onDeleted={onSaved} />
      )}
    </div>
  );
}
