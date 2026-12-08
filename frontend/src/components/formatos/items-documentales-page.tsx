"use client";

import { Fragment, useState } from "react";
import { Download1, PenToSquare, Trash1, Upload1 } from "@tailgrids/icons";
import { toast } from "sonner";
import { DeleteFormatoDialog, FormatoFormDialog } from "@/components/admin/formatos";
import { EditPlantillaDialog } from "@/components/admin/plantillas";
import { TablaAdmin } from "@/components/admin/tabla-admin";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { Dialog } from "@/components/common/dialog";
import { RequestError } from "@/components/common/request-error";
import { TableActionGroup, TableIconAction } from "@/components/common/table-actions";
import { Badge } from "@/components/tailgrids/core/badge";
import { Card } from "@/components/tailgrids/core/card";
import { TableCell, TableRow } from "@/components/tailgrids/core/table";
import { useAuth } from "@/context/auth-context";
import { useInstitutionalInvalidation, useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { apiDescargarFormato, apiFetchCatalogoDocumental, type FormatoDescargable, type ItemCatalogoDocumental } from "@/lib/api";

type Edicion =
  | { tipo: "item"; item: ItemCatalogoDocumental }
  | { tipo: "archivo"; item: ItemCatalogoDocumental; formato?: FormatoDescargable }
  | { tipo: "eliminar"; formato: FormatoDescargable };

export function ItemsDocumentalesPage({ administrar = false }: { administrar?: boolean }) {
  const { usuario } = useAuth();
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const { data, error, loading, reload } = useInstitutionalQuery(
    ["items-documentales", administrar],
    apiFetchCatalogoDocumental,
    30_000,
  );
  const invalidate = useInstitutionalInvalidation();
  const close = () => setEdicion(null);
  const onSaved = () => {
    setEdicion((actual) => (actual === edicion ? null : actual));
    invalidate("items-documentales", "formatos", "admin-catalog", "admin-config");
    void reload();
  };

  const esCatalogoBase = data?.semestres.find((s) => s.id === data.semestre_id)?.nombre === "2026-II";
  const seccionRaiz = administrar
    ? "Gestión académica"
    : usuario?.rol === "revisor"
      ? "Dirección de Escuela"
      : "Docencia";

  return (
    <div className="mt-6 space-y-5 px-4 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="text-2xl font-medium tracking-[-0.2px] text-text-primary sm:text-[28px]">
          Ítems documentales
        </h1>
        <Breadcrumbs
          items={[
            { label: seccionRaiz },
            { label: "Ítems documentales" },
          ]}
        />
      </header>
      {error && <RequestError error={error} pending={loading} stale={!!data} onRetry={reload} />}
      {loading && !data && <ContentSkeleton layout="items-table" />}
      {data && (
        <Card className="p-3 sm:p-5">
          <TablaAdmin
            titulo="Ítems documentales"
            datos={data.items}
            clase="max-lg:table-fixed max-lg:[&_th]:px-2"
            inicial={[{ id: "orden", desc: false }]}
            columnas={[
              { id: "orden", titulo: "Orden", valor: (item) => item.orden, clase: "hidden lg:table-cell" },
              { id: "nombre", titulo: "Ítem documental", valor: (item) => item.nombre },
              { id: "exigencia", titulo: "Exigencia", clase: "hidden lg:table-cell" },
              { id: "tipos", titulo: "Tipos de archivo admitidos", clase: "hidden lg:table-cell" },
              { id: "descarga", titulo: "Plantillas", clase: administrar ? "max-lg:w-48 lg:min-w-56" : "max-lg:w-24" },
            ]}
            vacio="Aún no hay ítems documentales registrados."
            fila={(item) => <FilaItem key={item.id} item={item} administrar={administrar} onEdit={setEdicion} />}
          />
        </Card>
      )}
      {edicion?.tipo === "item" && (
        <Dialog isOpen onOpenChange={(open) => { if (!open) close(); }}>
          <EditPlantillaDialog
            item={{
              ...edicion.item,
              descripcion: edicion.item.descripcion ?? "",
              es_oficial: esCatalogoBase,
              en_uso: esCatalogoBase && edicion.item.en_uso,
            }}
            onClose={close}
            onSaved={onSaved}
          />
        </Dialog>
      )}
      {edicion?.tipo === "archivo" && (
        <FormatoFormDialog
          isOpen
          onOpenChange={(open) => { if (!open) close(); }}
          initial={edicion.formato}
          itemFijo={{ id: edicion.item.id, nombre: edicion.item.nombre }}
          onSaved={onSaved}
        />
      )}
      {edicion?.tipo === "eliminar" && (
        <DeleteFormatoDialog formato={edicion.formato} onOpenChange={(open) => { if (!open) close(); }} onDeleted={onSaved} />
      )}
    </div>
  );
}

function FilaItem({
  item, administrar, onEdit,
}: {
  item: ItemCatalogoDocumental;
  administrar: boolean;
  onEdit: (edicion: Edicion) => void;
}) {
  const [descargando, setDescargando] = useState<number | null>(null);
  const tipos = item.tipos_permitidos.toUpperCase().split(",").join(", ");
  const exigencia = item.obligatoria ? "Obligatorio" : "Opcional";
  const formatos = item.formatos.length ? item.formatos : [null];
  const motivoSinPlantilla = item.codigo === "carga_horaria"
    ? "Solicitar en secretaría del departamento"
    : "Sin plantilla disponible";
  const descargar = async (archivo: FormatoDescargable) => {
    setDescargando(archivo.id);
    try {
      await apiDescargarFormato(archivo.id, archivo.nombre_archivo);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo descargar la plantilla.");
    } finally {
      setDescargando(null);
    }
  };

  return (
    <TableRow>
      <TableCell className="hidden tabular-nums lg:table-cell">{item.orden}</TableCell>
      <TableCell className="align-top max-lg:px-2 lg:min-w-48">
        <p className="font-medium text-text-primary [overflow-wrap:anywhere]">{item.nombre}</p>
        {item.descripcion && <p className="mt-1 text-sm text-text-secondary">{item.descripcion}</p>}
        <p className="mt-1 text-xs text-text-secondary lg:hidden">{exigencia} · {tipos}</p>
        {administrar && item.editable && (
          <TableIconAction label="Editar ítem" ariaLabel={`Editar ${item.nombre}`}
            icon={<PenToSquare size={16} aria-hidden="true" />} onClick={() => onEdit({ tipo: "item", item })} />
        )}
      </TableCell>
      <TableCell className="hidden lg:table-cell">
        <Badge color={item.obligatoria ? "warning" : "gray"} size="sm">
          {exigencia}
        </Badge>
      </TableCell>
      <TableCell className="hidden text-sm lg:table-cell">{tipos}</TableCell>
      <TableCell className="max-lg:px-2">
        <TableActionGroup className="flex w-full flex-nowrap justify-start gap-0.5 overflow-x-auto p-1 max-sm:gap-0">
          {formatos.map((formato) => {
            const nombre = formato?.titulo ?? `plantilla de ${item.nombre}`;
            const puedeGestionar = formato?.plantilla_id === item.id;
            const motivoGestion = formato ? "Plantilla heredada del catálogo base" : "Sin plantilla vinculada";
            return (
              <Fragment key={formato?.id ?? "sin-plantilla"}>
                <TableIconAction
                  label={`Descargar ${nombre}`}
                  disabled={!formato?.disponible || descargando !== null}
                  disabledReason={!formato ? motivoSinPlantilla : !formato.disponible
                    ? "Archivo pendiente de reemplazo" : descargando === formato.id ? "Descargando…" : undefined}
                  icon={<Download1 size={16} aria-hidden="true" focusable="false" />}
                  onClick={() => { if (formato) void descargar(formato); }}
                />
                {administrar && (
                  <>
                    <TableIconAction
                      label={`Editar ${formato ? "archivo " : ""}${nombre}`}
                      disabled={!puedeGestionar}
                      disabledReason={motivoGestion}
                      icon={<PenToSquare size={16} aria-hidden="true" />}
                      onClick={() => { if (formato) onEdit({ tipo: "archivo", item, formato }); }}
                    />
                    <TableIconAction
                      label={`Eliminar ${formato ? "archivo " : ""}${nombre}`}
                      tone="danger"
                      disabled={!puedeGestionar}
                      disabledReason={motivoGestion}
                      icon={<Trash1 size={16} aria-hidden="true" />}
                      onClick={() => { if (formato) onEdit({ tipo: "eliminar", formato }); }}
                    />
                  </>
                )}
              </Fragment>
            );
          })}
          {administrar && (
            <TableIconAction
              label="Subir plantilla"
              ariaLabel={`Subir plantilla de ${item.nombre}`}
              icon={<Upload1 size={16} aria-hidden="true" focusable="false" />}
              onClick={() => onEdit({ tipo: "archivo", item })}
            />
          )}
        </TableActionGroup>
      </TableCell>
    </TableRow>
  );
}
