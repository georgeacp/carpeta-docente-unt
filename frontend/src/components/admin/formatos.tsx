"use client";

import { useState } from "react";
import { toast } from "sonner";
import { SelectField, type SelectOption } from "@/components/common/select-field";
import { Button } from "@/components/tailgrids/core/button";
import { Dialog, DialogTitle } from "@/components/common/dialog";
import { useSubmission } from "@/hooks/use-submission";
import {
  apiActualizarFormato,
  apiCrearFormato,
  apiEliminarFormato,
  FormatoDescargable,
} from "@/lib/api";
import { formatFileSize } from "@/utils/format-file-size";
import { adminInputClass as inputClass } from "./admin-form";

const ACCEPTED_FORMAT_EXTENSIONS = ".pdf,.docx,.xlsx,.pptx,.doc,.xls";

export function FormatoFormDialog({
  isOpen,
  onOpenChange,
  initial,
  itemFijo,
  plantillaOptions,
  onSaved,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: FormatoDescargable;
  onSaved: () => void;
} & (
  | { itemFijo: SelectOption; plantillaOptions?: never }
  | { itemFijo?: never; plantillaOptions: SelectOption[] | undefined; initial: FormatoDescargable }
)) {
  const state = useSubmission();
  const [titulo, setTitulo] = useState(initial?.titulo ?? "");
  const [descripcion, setDescripcion] = useState(initial?.descripcion ?? "");
  const [plantillaId, setPlantillaId] = useState(String(initial?.plantilla_id ?? ""));
  const [archivo, setArchivo] = useState<File | null>(null);

  const isEdit = Boolean(initial);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await state.run(async () => {
      if (!isEdit && !archivo) {
        throw new Error("Selecciona un archivo para registrar el formato.");
      }
      const destino = itemFijo ? Number(itemFijo.id) : plantillaId ? Number(plantillaId) : null;
      if (isEdit && initial) {
        await apiActualizarFormato(initial.id, {
          titulo,
          descripcion: descripcion.trim() || null,
          plantilla_id: destino,
          archivo,
        });
        toast.success("Formato actualizado.");
      } else if (archivo) {
        await apiCrearFormato({
          titulo,
          descripcion: descripcion.trim() || null,
          plantilla_id: destino,
          archivo,
        });
        toast.success("Formato registrado.");
      }
      onSaved();
    });
  };

  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (open || !state.pending) onOpenChange(open);
      }}
      isDismissable={!state.pending}
      isKeyboardDismissDisabled={state.pending}
      showCloseButton={!state.pending}
    >
      <DialogTitle>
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

        {itemFijo ? (
          <p className="text-sm text-text-secondary">{itemFijo.nombre}</p>
        ) : (
          <SelectField label="Ítem documental" value={plantillaId} onChange={setPlantillaId}
            options={plantillaOptions ?? []} emptyLabel="Sin vincular" disabled={state.pending || !plantillaOptions} />
        )}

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
  );
}

export function DeleteFormatoDialog({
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
    <Dialog
      isOpen={formato !== null}
      onOpenChange={(open) => {
        if (open || !state.pending) onOpenChange(open);
      }}
      isDismissable={!state.pending}
      isKeyboardDismissDisabled={state.pending}
      showCloseButton={!state.pending}
    >
      <DialogTitle>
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
  );
}
