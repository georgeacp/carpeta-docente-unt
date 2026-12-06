"use client";

import { useState } from "react";
import { toast } from "sonner";
import { AccionesDocumento } from "@/components/carpetas/visor-documento";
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
import { useI18n } from "@/context/i18n-context";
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
  const { t } = useI18n();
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
        : `${p.nombre}${t("formatos.legacyCatalogSuffix")}`,
    }));

  const onMutated = () => {
    invalidate("formatos");
  };

  return (
    <div className="space-y-6 px-4 py-7 sm:px-7 lg:px-10 lg:py-9">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">
            {t("modules.formatos")}
          </h1>
          <p className="mt-2 text-sm text-text-secondary">
            {t("formatos.adminHint")}
          </p>
        </div>
        <Button
          appearance="outline"
          onPress={reloadFormatos}
          isDisabled={formatosLoading}
        >
          {t("modules.refresh")}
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
              {t("formatos.tableTitle")} ({formatos?.length ?? 0})
            </CardTitle>
            <Button
              size="xl"
              className="w-full sm:w-auto"
              onPress={() => setCreando(true)}
            >
              {t("formatos.new")}
            </Button>
          </CardHeader>

          {!formatos?.length ? (
            <p className="py-4 text-sm text-text-secondary">
              {t("modules.emptyCatalog")}
            </p>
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
                {formatos.map((fmt) => (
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
                      <div className="inline-flex flex-wrap items-center justify-end gap-2">
                        <AccionesDocumento
                          nombre={fmt.nombre_archivo}
                          origen={{ tipo: "formato", id: fmt.id }}
                          revision={fmt.fecha_actualizacion}
                          archivoVacio={fmt.archivo_vacio}
                          previsualizable={fmt.previsualizable}
                        />
                        <Button
                          size="xs"
                          appearance="outline"
                          className="min-h-11"
                          onPress={() => setEditando({ ...fmt })}
                        >
                          {t("common.edit")}
                        </Button>
                        <Button
                          size="xs"
                          variant="danger"
                          appearance="outline"
                          className="min-h-11"
                          onPress={() => setEliminando({ ...fmt })}
                        >
                          {t("common.delete")}
                        </Button>
                      </div>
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
  const { t } = useI18n();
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
        throw new Error(t("formatos.fileRequired"));
      }
      const parsedPlantillaId = plantillaId ? Number(plantillaId) : null;
      if (isEdit && initial) {
        await apiActualizarFormato(initial.id, {
          titulo,
          descripcion: descripcion.trim() || null,
          plantilla_id: parsedPlantillaId,
          archivo,
        });
        toast.success(t("formatos.updated"));
      } else if (archivo) {
        await apiCrearFormato({
          titulo,
          descripcion: descripcion.trim() || null,
          plantilla_id: parsedPlantillaId,
          archivo,
        });
        toast.success(t("formatos.created"));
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
          {isEdit ? t("formatos.edit") : t("formatos.new")}
        </DialogTitle>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="formato-titulo"
              className="mb-1 block text-sm font-medium text-text-secondary"
            >
              {t("formatos.fieldTitle")}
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
              {t("formatos.fieldDescription")}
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
            label={t("formatos.fieldItem")}
            value={plantillaId}
            onChange={setPlantillaId}
            emptyLabel={t("formatos.emptyItemOption")}
            options={plantillaOptions}
            disabled={state.pending}
          />

          <div>
            <label
              htmlFor="formato-archivo"
              className="mb-1 block text-sm font-medium text-text-secondary"
            >
              {isEdit ? t("formatos.fieldFileOptional") : t("formatos.fieldFile")}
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
              {t("formatos.acceptedHint")}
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
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              variant="primary"
              className="min-h-11"
              isDisabled={state.pending}
            >
              {state.pending
                ? t("modules.saving")
                : isEdit
                  ? t("common.saveChanges")
                  : t("common.save")}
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
  const { t } = useI18n();
  const state = useSubmission();

  const confirmar = async () => {
    if (!formato) return;
    await state.run(async () => {
      await apiEliminarFormato(formato.id);
      toast.success(t("formatos.deleted"));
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
          {t("formatos.delete")}
        </DialogTitle>
        {formato && (
          <p className="mt-2 text-sm text-text-secondary">
            {t("formatos.deleteConfirm", {
              title: formato.titulo,
              file: formato.nombre_archivo,
            })}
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
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            variant="danger"
            className="min-h-11"
            isDisabled={state.pending}
            onPress={() => void confirmar()}
          >
            {state.pending ? t("formatos.deleting") : t("formatos.confirmDelete")}
          </Button>
        </div>
      </Dialog>
    </Backdrop>
  );
}
