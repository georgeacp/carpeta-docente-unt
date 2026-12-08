"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { Dialog, DialogTitle } from "@/components/common/dialog";
import { RequestError } from "@/components/common/request-error";
import { SelectField } from "@/components/common/select-field";
import { Button } from "@/components/tailgrids/core/button";
import { Checkbox } from "@/components/tailgrids/core/checkbox";
import { useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { useSubmission } from "@/hooks/use-submission";
import { apiAplicarMigracionCatalogo, apiDescargarEvidenciaMigracion, apiPrevisualizarMigracionCatalogo, type MigracionCatalogo } from "@/lib/api";
import { ApiError } from "@/lib/api-error";

export function MigracionCatalogoAction({ curso, semestre, disabled, hasDraft, onApplied }: {
  curso: number;
  semestre: number;
  disabled: boolean;
  hasDraft: boolean;
  onApplied: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button appearance="outline" isDisabled={disabled} onPress={() => setOpen(true)}>Revisar migración de ítems</Button>
      {open && (
        <VistaMigracion
          curso={curso}
          semestre={semestre}
          hasDraft={hasDraft}
          onClose={() => setOpen(false)}
          onApplied={() => { setOpen(false); onApplied(); }}
        />
      )}
    </>
  );
}

function VistaMigracion({ curso, semestre, hasDraft, onClose, onApplied }: {
  curso: number;
  semestre: number;
  hasDraft: boolean;
  onClose: () => void;
  onApplied: () => void;
}) {
  const load = useCallback((signal: AbortSignal) => apiPrevisualizarMigracionCatalogo(curso, semestre, signal), [curso, semestre]);
  const { data, loading, error, reload } = useInstitutionalQuery(["migracion-catalogo", curso, semestre], load, 0);
  const state = useSubmission();
  const submit = async (vista: MigracionCatalogo, correspondencias: { documento_id: number; plantilla_id: number }[]) => {
    await state.run(async () => {
      try {
        await apiAplicarMigracionCatalogo(curso, semestre, vista.token, correspondencias);
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) await reload();
        throw error;
      }
      onApplied();
      toast.success("Se actualizaron los requisitos de los hitos del curso.");
    });
  };
  return (
    <Dialog isOpen onOpenChange={(open) => { if (!open && !state.pending) onClose(); }}
      showCloseButton={!state.pending} isKeyboardDismissDisabled={state.pending} className="max-w-3xl">
      <DialogTitle className="pr-8">Migración de ítems documentales</DialogTitle>
      {error && <RequestError error={error} pending={loading} onRetry={reload} stale={!!data} />}
      {loading && !data ? (
        <div className="mt-4">
          <ContentSkeleton layout="list" />
        </div>
      ) : loading ? (
        <p className="mt-4 text-sm text-text-secondary" role="status">Actualizando vista previa…</p>
      ) : null}
      {data && (
        <CorrespondenciasMigracion key={data.token} vista={data} pending={state.pending || loading}
          hasDraft={hasDraft}
          onClose={onClose} onSubmit={(valores) => void submit(data, valores)}
          onDownload={(id, nombre) => apiDescargarEvidenciaMigracion(curso, semestre, id, nombre)} />
      )}
      {state.error && <p role="alert" className="mt-4 text-sm text-badge-warning-text">{state.error}</p>}
    </Dialog>
  );
}

const estados: Record<string, string> = {
  borrador: "Borrador", en_progreso: "En progreso", enviada: "En revisión", reenviada: "En revisión",
  observada: "En subsanación", aprobada: "Aprobada", sin_ciclo: "Sin ciclo",
};

function CorrespondenciasMigracion({ vista, pending, hasDraft, onClose, onSubmit, onDownload }: {
  vista: MigracionCatalogo;
  pending: boolean;
  hasDraft: boolean;
  onClose: () => void;
  onSubmit: (correspondencias: { documento_id: number; plantilla_id: number }[]) => void;
  onDownload: (id: number, nombre: string) => Promise<void>;
}) {
  const [seleccion, setSeleccion] = useState<Record<number, number>>({});
  const [descartarBorrador, setDescartarBorrador] = useState(false);
  const puedeMigrar = vista.puede_aplicar && !pending && (!hasDraft || descartarBorrador);
  const nombres = new Map(vista.items.map(({ id, nombre }) => [id, nombre]));
  const correspondencias = Object.entries(seleccion).flatMap(([doc, item]) =>
    item ? [{ documento_id: Number(doc), plantilla_id: item }] : [],
  );

  return (
    <form className="mt-4 space-y-4" onSubmit={(event) => {
      event.preventDefault();
      if (puedeMigrar) onSubmit(correspondencias);
    }}>
      {vista.motivo && <p className="rounded-lg bg-background-gray-secondary_alt p-3 text-sm text-text-primary" role="status">{vista.motivo}</p>}
      {!!vista.hitos.length && <p className="text-sm text-text-secondary">Hitos que se actualizarán: {vista.hitos.map((hito) => hito.nombre).join(", ")}.</p>}
      {vista.puede_aplicar && (
        <p className="text-sm text-text-secondary">
          Selecciona un destino solo si el archivo cubre el nuevo requisito. El docente podrá presentarlo para una nueva revisión.
        </p>
      )}
      <fieldset disabled={pending} className="space-y-4">
        <legend className="sr-only">Correspondencias por sección</legend>
        {vista.carpetas.map((carpeta) => {
          const elegidos = new Set(carpeta.documentos.map((d) => seleccion[d.id]).filter(Boolean));
          const restantes = carpeta.pendientes.filter((id) => !elegidos.has(id));
          return (
            <section key={carpeta.id} className="space-y-3 rounded-xl border border-card-border p-4">
              <h3 className="text-sm font-semibold text-text-primary">Sección {carpeta.seccion} · {estados[carpeta.estado] ?? carpeta.estado}</h3>
              {carpeta.documentos.map((doc) => (
                <div key={doc.id} className="space-y-1">
                  <p className="text-xs text-text-secondary">{doc.item_anterior}</p>
                  {doc.disponible && (
                    <Button type="button" variant="ghost" size="sm" aria-label={`Descargar ${doc.nombre}, versión ${doc.version}`}
                      onPress={() => void onDownload(doc.id, doc.nombre).catch((error) => {
                        toast.error(error instanceof Error ? error.message : "No se pudo descargar la evidencia.");
                      })}>
                      Descargar evidencia
                    </Button>
                  )}
                  <SelectField
                    label={`${doc.nombre} · versión ${doc.version}`}
                    value={seleccion[doc.id] || ""}
                    emptyLabel={doc.destinos.length ? "Conservar como antecedente" : "Sin destino disponible"}
                    options={doc.destinos.map((id) => ({
                      id,
                      nombre: `${nombres.get(id)}${id === doc.sugerencia ? " (sugerido)" : ""}`,
                      disabled: elegidos.has(id) && seleccion[doc.id] !== id,
                    }))}
                    disabled={!doc.destinos.length || pending || !vista.puede_aplicar}
                    onChange={(valor) => setSeleccion((previa) => ({ ...previa, [doc.id]: Number(valor) }))}
                  />
                </div>
              ))}
              {!!restantes.length && (
                <details className="text-sm text-text-secondary">
                  <summary className="cursor-pointer">
                    {restantes.length === 1 ? "1 ítem quedaría pendiente de archivo" : `${restantes.length} ítems quedarían pendientes de archivo`}
                  </summary>
                  <ul className="mt-2 list-disc space-y-1 pl-4">{restantes.map((id) => <li key={id}>{nombres.get(id)}</li>)}</ul>
                </details>
              )}
            </section>
          );
        })}
      </fieldset>
      {vista.puede_aplicar && hasDraft && (
        <div className="space-y-2 text-sm text-text-secondary">
          <p>Tienes cambios sin guardar en la configuración. Cancela para volver al editor y guardarlos.</p>
          <Checkbox isSelected={descartarBorrador} onChange={setDescartarBorrador} isDisabled={pending}>
            Descartar los cambios sin guardar al migrar
          </Checkbox>
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" isDisabled={pending} onPress={onClose}>Cancelar</Button>
        {vista.puede_aplicar && <Button type="submit" isDisabled={!puedeMigrar}>{pending ? "Migrando…" : "Migrar todo el curso"}</Button>}
      </div>
    </form>
  );
}
