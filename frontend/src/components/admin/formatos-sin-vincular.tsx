"use client";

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

export function AdminFormatos() {
  const formatos = useInstitutionalQuery(["formatos"], (signal) => apiFetchFormatos(undefined, signal));
  const catalogo = useInstitutionalQuery(["admin-catalog"], apiFetchCatalogoAdmin);
  const invalidate = useInstitutionalInvalidation();
  const [edicion, setEdicion] = useState<{ tipo: "editar" | "eliminar"; formato: FormatoDescargable } | null>(null);

  const onOpenChange = (open: boolean) => { if (!open) setEdicion(null); };
  const onSaved = () => {
    setEdicion((actual) => actual === edicion ? null : actual);
    invalidate("formatos", "items-documentales");
  };

  return (
    <div className="mt-6 space-y-5 px-4 lg:px-6">
      <h1 className="text-2xl font-medium text-text-primary">Formatos sin vincular</h1>
      {formatos.error && <RequestError error={formatos.error} pending={formatos.loading} onRetry={formatos.reload} />}
      {catalogo.error && <RequestError error={catalogo.error} pending={catalogo.loading} onRetry={catalogo.reload} />}
      {formatos.loading && !formatos.data && <ContentSkeleton layout="table" />}
      {formatos.data && (
        <Card className="p-3 sm:p-5">
          <TablaAdmin
            titulo="Formatos sin vincular"
            inicial={[{ id: "titulo", desc: false }]}
            datos={formatos.data.filter((formato) => formato.plantilla_id === null)}
            columnas={[
              { id: "titulo", titulo: "Formato", valor: (formato) => formato.titulo },
              { id: "acciones", titulo: "Acciones" },
            ]}
            vacio="No hay formatos sin vincular."
            fila={(formato) => (
              <TableRow key={formato.id}>
                <TableCell>
                  <p className="font-medium text-text-primary">{formato.titulo}</p>
                  <p className="text-sm text-text-secondary">{formato.nombre_archivo}</p>
                </TableCell>
                <TableCell>
                  <TableActionGroup>
                    <TableIconAction label={`Editar ${formato.titulo}`} disabled={!catalogo.data}
                      icon={<PenToSquare size={16} aria-hidden="true" />}
                      onClick={() => setEdicion({ tipo: "editar", formato })} />
                    <TableIconAction label={`Eliminar ${formato.titulo}`} tone="danger"
                      icon={<Trash1 size={16} aria-hidden="true" />}
                      onClick={() => setEdicion({ tipo: "eliminar", formato })} />
                  </TableActionGroup>
                </TableCell>
              </TableRow>
            )}
          />
        </Card>
      )}
      {edicion?.tipo === "editar" && (
        <FormatoFormDialog isOpen onOpenChange={onOpenChange} initial={edicion.formato}
          plantillaOptions={catalogo.data?.plantillas ?? []} onSaved={onSaved} />
      )}
      {edicion?.tipo === "eliminar" && (
        <DeleteFormatoDialog formato={edicion.formato} onOpenChange={onOpenChange} onDeleted={onSaved} />
      )}
    </div>
  );
}
