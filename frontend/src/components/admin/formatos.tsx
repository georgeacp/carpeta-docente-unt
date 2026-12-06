"use client";

import { useState } from "react";
import { toast } from "sonner";
import { AccionesDocumento } from "@/components/carpetas/visor-documento";
import { TableActionGroup, TableIconAction } from "@/components/common/table-actions";
import { PenToSquare, Trash1 } from "@tailgrids/icons";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { RequestError } from "@/components/common/request-error";
import { SelectField, SelectOption } from "@/components/common/select-field";
import { Badge } from "@/components/tailgrids/core/badge";
import { Button } from "@/components/tailgrids/core/button";
import { Card, CardHeader, CardTitle } from "@/components/tailgrids/core/card";
import { Dialog, DialogTitle } from "@/components/tailgrids/core/dialog";
import { Backdrop } from "@/components/tailgrids/core/overlay";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRoot,
  TableRow,
} from "@/components/tailgrids/core/table";
import {
  useInstitutionalInvalidation,
  useInstitutionalQuery,
} from "@/hooks/use-institutional-query";
import { useSubmission } from "@/hooks/use-submission";
import {
  apiActualizarFormato,
  apiCrearFormato,
  apiEliminarFormato,
  apiFetchCatalogoAdmin,
  apiFetchFormatos,
  CatalogoAdmin,
  FormatoDescargable,
} from "@/lib/api";
import { formatFileSize } from "@/utils/format-file-size";
import { adminInputClass as inputClass } from "./admin-form";

const ACCEPTED_FORMAT_EXTENSIONS = ".pdf,.docx,.xlsx,.pptx,.doc,.xls";
const dialogSurfaceClass =
  "max-h-[90vh] overflow-y-auto border-card-border bg-card-background p-4 shadow-xl [--input-background:var(--card-surface-area)] sm:p-6";

export function AdminFormatos() {
  const invalidate = useInstitutionalInvalidation();

  const {
    data: formatos,
    error: formatosError,
    loading: formatosLoading,
    reload: reloadFormatos,
  } = useInstitutionalQuery<FormatoDescargable[]>(
    ["formatos"],
    (signal) => apiFetchFormatos(undefined, signal),
    60_000,
  );

  const { data: catalogo } = useInstitutionalQuery<CatalogoAdmin>(
    ["admin-catalog"],
    apiFetchCatalogoAdmin,
    60_000,
  );

  const [creando, setCreando] = useState(false);
  const [editando, setEditando] = useState<FormatoDescargable | null>(null);
  const [eliminando, setEliminando] = useState<FormatoDescargable | null>(null);

  const plantillaOptions: SelectOption[] = [...(catalogo?.plantillas ?? [])]
    .sort((a, b) => {
      const oficialDiff =
        Number(Boolean(b.es_oficial)) - Number(Boolean(a.es_oficial));
      if (oficialDiff !== 0) return oficialDiff;
      return a.orden - b.orden;
    })
    .map((p) => ({
      id: p.id,
      nombre: p.es_oficial
        ? p.nombre
        : `${p.nombre} (catálogo anterior)`,
    }));

  const onMutated = () => {
    invalidate("formatos");
  };

  return (
    <div className="space-y-6 px-4 py-7 sm:px-7 lg:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">
            Formatos
          </h1>
          <p className="mt-2 text-sm text-text-secondary">
            Administra los formatos descargables disponibles para los docentes y su vínculo opcional con los ítems documentales.
          </p>
        </div>
        <Button
          appearance="outline"
          onPress={reloadFormatos}
          isDisabled={formatosLoading}
        >
          Actualizar
        </Button>
      </header>

      {formatosError && (
        <RequestError
          error={formatosError}
          onRetry={reloadFormatos}
          stale={!!formatos}
          pending={formatosLoading}
        />
      )}

      {formatosLoading && !formatos ? (
        <ContentSkeleton layout="table" />
      ) : (
        <Card>
          <CardHeader className="mb-4">
            <CardTitle>
              Catálogo de formatos descargables ({formatos?.length ?? 0})
            </CardTitle>
            <Button
              size="xl"
              className="w-full sm:w-auto"
              onPress={() => setCreando(true)}
            >
              Nuevo formato
            </Button>
          </CardHeader>

          {!formatos?.length ? (
            <p className="py-4 text-sm text-text-secondary">
              Aún no hay registros. Use la acción de creación para agregar el primero.
            </p>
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
                {formatos.map((fmt) => (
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
                      <TableActionGroup>
                        <AccionesDocumento
                          nombre={fmt.nombre_archivo}
                          origen={{ tipo: "formato", id: fmt.id }}
                          revision={fmt.fecha_actualizacion}
                          archivoVacio={fmt.archivo_vacio}
                          previsualizable={fmt.previsualizable}
                          compact
                        />
                        <TableIconAction
                          label="Editar formato"
                          ariaLabel={`Editar formato ${fmt.titulo}`}
                          icon={<PenToSquare size={18} aria-hidden="true" focusable="false" />}
                          onClick={() => setEditando({ ...fmt })}
                        />
                        <TableIconAction
                          label="Eliminar formato"
                          ariaLabel={`Eliminar formato ${fmt.titulo}`}
                          icon={<Trash1 size={18} aria-hidden="true" focusable="false" />}
                          tone="danger"
                          onClick={() => setEliminando({ ...fmt })}
                        />
                      </TableActionGroup>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </TableRoot>
          )}
        </Card>
      )}

      <FormatoFormDialog
        key={creando ? "create-formato-open" : "create-formato-closed"}
        isOpen={creando}
        onOpenChange={setCreando}
        plantillaOptions={plantillaOptions}
        onSaved={() => {
          setCreando(false);
          onMutated();
        }}
      />

      <FormatoFormDialog
        key={editando ? `edit-formato-${editando.id}` : "edit-formato-none"}
        isOpen={editando !== null}
        onOpenChange={(open) => {
          if (!open) setEditando(null);
        }}
        initial={editando ?? undefined}
        plantillaOptions={plantillaOptions}
        onSaved={() => {
          setEditando(null);
          onMutated();
        }}
      />

      <DeleteFormatoDialog
        key={eliminando ? `del-formato-${eliminando.id}` : "del-formato-none"}
        formato={eliminando}
        onOpenChange={(open) => {
          if (!open) setEliminando(null);
        }}
        onDeleted={() => {
          setEliminando(null);
          onMutated();
        }}
      />
    </div>
  );
}

function FormatoFormDialog({
  isOpen,
  onOpenChange,
  initial,
  plantillaOptions,
  onSaved,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: FormatoDescargable;
  plantillaOptions: SelectOption[];
  onSaved: () => void;
}) {
  const state = useSubmission();
  const [titulo, setTitulo] = useState(initial?.titulo ?? "");
  const [descripcion, setDescripcion] = useState(initial?.descripcion ?? "");
  const [plantillaId, setPlantillaId] = useState<string>(
    initial?.plantilla_id ? String(initial.plantilla_id) : "",
  );
  const [archivo, setArchivo] = useState<File | null>(null);

  const isEdit = Boolean(initial);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await state.run(async () => {
      if (!isEdit && !archivo) {
        throw new Error("Selecciona un archivo para registrar el formato.");
      }
      const parsedPlantillaId = plantillaId ? Number(plantillaId) : null;
      if (isEdit && initial) {
        await apiActualizarFormato(initial.id, {
          titulo,
          descripcion: descripcion.trim() || null,
          plantilla_id: parsedPlantillaId,
          archivo,
        });
        toast.success("Formato actualizado.");
      } else if (archivo) {
        await apiCrearFormato({
          titulo,
          descripcion: descripcion.trim() || null,
          plantilla_id: parsedPlantillaId,
          archivo,
        });
        toast.success("Formato registrado.");
      }
      onSaved();
    });
  };

  return (
    <Backdrop
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (open || !state.pending) onOpenChange(open);
      }}
      isDismissable={!state.pending}
      isKeyboardDismissDisabled={state.pending}
    >
      <Dialog showCloseButton={!state.pending} className={dialogSurfaceClass}>
        <DialogTitle className="leading-6 text-text-primary">
          {isEdit ? "Editar formato" : "Nuevo formato"}
        </DialogTitle>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="formato-titulo"
              className="mb-1 block text-sm font-medium text-text-secondary"
            >
              Título del formato
            </label>
            <input
              id="formato-titulo"
              type="text"
              required
              minLength={2}
              maxLength={200}
              disabled={state.pending}
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label
              htmlFor="formato-descripcion"
              className="mb-1 block text-sm font-medium text-text-secondary"
            >
              Descripción (opcional)
            </label>
            <textarea
              id="formato-descripcion"
              rows={2}
              maxLength={2000}
              disabled={state.pending}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              className="w-full rounded-lg border border-input-border bg-input-background px-3 py-2 text-base text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:text-sm"
            />
          </div>

          <SelectField
            id="formato-plantilla"
            label="Ítem documental asociado"
            value={plantillaId}
            onChange={setPlantillaId}
            emptyLabel="Sin ítem documental asociado (formato general)"
            options={plantillaOptions}
            disabled={state.pending}
          />

          <div>
            <label
              htmlFor="formato-archivo"
              className="mb-1 block text-sm font-medium text-text-secondary"
            >
              {isEdit ? "Reemplazar archivo (opcional)" : "Archivo de plantilla"}
            </label>
            <input
              id="formato-archivo"
              type="file"
              required={!isEdit}
              disabled={state.pending}
              accept={ACCEPTED_FORMAT_EXTENSIONS}
              onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
              className="block w-full rounded-lg border border-input-border bg-input-background px-3 py-2 text-sm text-text-primary file:mr-3 file:rounded-md file:border-0 file:bg-brand-100 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-brand-600"
            />
            {isEdit && initial && (
              <p className="mt-1 text-xs text-text-tertiary">
                {initial.nombre_archivo} ({formatFileSize(initial.tamano_mb)})
              </p>
            )}
            <p className="mt-1 text-xs text-text-tertiary">
              Formatos permitidos: PDF, DOCX, XLSX, PPTX, DOC, XLS. Se permiten archivos en blanco (0 B).
            </p>
          </div>

          {state.error && (
            <p role="alert" className="text-sm text-badge-warning-text">
              {state.error}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="ghost"
              className="min-h-11"
              isDisabled={state.pending}
              onPress={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              className="min-h-11"
              isDisabled={state.pending}
            >
              {state.pending
                ? "Guardando…"
                : isEdit
                  ? "Guardar Cambios"
                  : "Guardar"}
            </Button>
          </div>
        </form>
      </Dialog>
    </Backdrop>
  );
}

function DeleteFormatoDialog({
  formato,
  onOpenChange,
  onDeleted,
}: {
  formato: FormatoDescargable | null;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}) {
  const state = useSubmission();

  const confirmar = async () => {
    if (!formato) return;
    await state.run(async () => {
      await apiEliminarFormato(formato.id);
      toast.success("Formato eliminado.");
      onDeleted();
    });
  };

  return (
    <Backdrop
      isOpen={formato !== null}
      onOpenChange={(open) => {
        if (open || !state.pending) onOpenChange(open);
      }}
      isDismissable={!state.pending}
      isKeyboardDismissDisabled={state.pending}
    >
      <Dialog showCloseButton={!state.pending} className={dialogSurfaceClass}>
        <DialogTitle className="leading-6 text-text-primary">
          Eliminar formato
        </DialogTitle>
        {formato && (
          <p className="mt-2 text-sm text-text-secondary">
            {`Se eliminará el formato «${formato.titulo}» (${formato.nombre_archivo}) y su archivo almacenado. Esta acción no se puede deshacer.`}
          </p>
        )}
        {state.error && (
          <p role="alert" className="mt-3 text-sm text-badge-warning-text">
            {state.error}
          </p>
        )}
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="ghost"
            className="min-h-11"
            isDisabled={state.pending}
            onPress={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            className="min-h-11"
            isDisabled={state.pending}
            onPress={() => void confirmar()}
          >
            {state.pending ? "Eliminando…" : "Confirmar eliminación"}
          </Button>
        </div>
      </Dialog>
    </Backdrop>
  );
}
