"use client";

import { nombresHito } from "@/lib/academic-labels";

import { toast } from "sonner";
import { useCallback, useState } from "react";
import { RequestError } from "@/components/common/request-error";
import { SelectField } from "@/components/common/select-field";
import { Button } from "@/components/tailgrids/core/button";
import { PendingButton } from "@/components/common/pending-button";
import { Checkbox } from "@/components/tailgrids/core/checkbox";
import { useInstitutionalInvalidation, useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { useSubmission } from "@/hooks/use-submission";
import {
  apiFetchConfiguracion,
  apiFetchProrrogas,
  apiGuardarConfiguracion,
  CatalogoAdmin,
  ConfiguracionCurso,
} from "@/lib/api";
import { ApiError } from "@/lib/api-error";
import { academicDeadline } from "@/lib/academic-dates";
import { ProrrogasConfiguracion } from "./prorrogas-configuracion";
import { MigracionCatalogoAction } from "./migracion-catalogo";

const input =
  "min-h-11 w-full rounded-lg border border-input-border bg-input-background px-3 py-2 text-base text-text-primary focus-visible:outline-2 focus-visible:outline-brand-500 sm:text-sm";

type ConfigurationDraft = {
  baseline: ConfiguracionCurso;
  hitos: ConfiguracionCurso["hitos"];
};

export function Configuracion({ catalogo }: { catalogo: CatalogoAdmin }) {
  const [curso, setCurso] = useState(catalogo.cursos[0]?.id ?? 0);

  const [semestre, setSemestre] = useState(
    catalogo.semestres.find((s) => s.activo)?.id ??
      catalogo.semestres[0]?.id ??
      0,
  );

  return (
    <section className="space-y-5">
      <p className="max-w-3xl text-sm leading-6 text-text-secondary">
        Selecciona los requisitos y fechas de cada hito. La primera carga exitosa de documentos bloquea esta configuración para todo el curso y semestre.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Curso"
          value={curso}
          onChange={(v) => setCurso(Number(v))}
          options={catalogo.cursos.map((c) => ({
            id: c.id,
            nombre: `${c.codigo} · ${c.nombre}`,
          }))}
          className="gap-2"
          labelClassName="font-normal text-text-secondary"
        />
        <SelectField
          label="Semestre"
          value={semestre}
          onChange={(v) => setSemestre(Number(v))}
          options={catalogo.semestres.map((s) => ({
            id: s.id,
            nombre: s.nombre,
          }))}
          className="gap-2"
          labelClassName="font-normal text-text-secondary"
        />
      </div>
      {curso && semestre ? (
        <ConfigurationLoader
          key={`${curso}-${semestre}`}
          curso={curso}
          semestre={semestre}
          catalogo={catalogo}
        />
      ) : (
        <p className="text-text-secondary">Registra un curso y un semestre para configurar sus hitos.</p>
      )}
    </section>
  );
}

function ConfigurationLoader({
  curso,
  semestre,
  catalogo,
}: {
  curso: number;
  semestre: number;
  catalogo: CatalogoAdmin;
}) {
  const [editorRevision, setEditorRevision] = useState(0);
  const [draft, setDraft] = useState<ConfigurationDraft | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(
    (signal: AbortSignal) => apiFetchConfiguracion(curso, semestre, signal),
    [curso, semestre],
  );
  const loadProrrogas = useCallback(
    (signal: AbortSignal) =>
      apiFetchProrrogas({ curso_id: curso, semestre_id: semestre }, signal),
    [curso, semestre],
  );

  const { data, error, loading, reload, setData } = useInstitutionalQuery(["admin-config", curso, semestre], load);
  const invalidate = useInstitutionalInvalidation();
  const {
    data: prorrogas,
    loading: loadingProrrogas,
    error: errorProrrogas,
    reload: reloadProrrogas,
  } = useInstitutionalQuery(["admin-extensions", curso, semestre], loadProrrogas);

  const refresh = async () => {
    const result = await reload();
    if (result.isSuccess) {
      setDraft(null);
      setEditorRevision((revision) => revision + 1);
    }
  };

  return (
    <div className="space-y-5">
      <PendingButton appearance="outline" isDisabled={saving} isPending={loading} pendingLabel="Actualizando…" onPress={refresh}>
        Actualizar
      </PendingButton>
      {catalogo.semestres.some((s) => s.id === semestre && s.nombre === "2026-II") && (
        <MigracionCatalogoAction curso={curso} semestre={semestre} disabled={loading || saving} hasDraft={draft !== null} onApplied={() => {
          setDraft(null);
          invalidate("admin-catalog", "admin-config", "items-documentales", "migracion-catalogo", "report-preview",
            "my-folders", "review-folders", "docente-folder", "revisor-folder");
          void refresh();
        }} />
      )}
      {error && (
        <RequestError
          error={error}
          onRetry={refresh}
          pending={loading || saving}
          stale={!!data}
        />
      )}
      {loading && !data ? (
        <ContentSkeleton layout="config-milestones" />
      ) : (
        data && (
          <>
            <ConfigurationEditor
              key={editorRevision}
              initial={data}
              catalogo={catalogo}
              draft={draft}
              onDraftChange={setDraft}
              refreshing={loading}
              onSave={async (draft) => {
                setSaving(true);
                try {
                  setData(await apiGuardarConfiguracion(draft));
                  setDraft(null);
                  invalidate("admin-catalog", "report-preview");
                  setEditorRevision((revision) => revision + 1);
                  toast.success("Configuración guardada.");
                } finally {
                  setSaving(false);
                }
              }}
            />
            <ProrrogasConfiguracion
              curso={curso}
              semestre={semestre}
              hitos={data.hitos}
              prorrogas={prorrogas ?? null}
              loading={loadingProrrogas}
              error={errorProrrogas}
              onReloadProrrogas={reloadProrrogas}
              onProrrogaCreated={() => {
                invalidate("admin-config", "admin-extensions", "admin-catalog", "report-preview");
              }}
            />
          </>
        )
      )}
    </div>
  );
}

function limaInput(iso: string) {
  return new Date(new Date(iso).getTime() - 5 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 16);
}

function ConfigurationEditor({
  initial,
  catalogo,
  draft,
  onDraftChange,
  refreshing,
  onSave,
}: {
  initial: ConfiguracionCurso;
  catalogo: CatalogoAdmin;
  draft: ConfigurationDraft | null;
  onDraftChange: (draft: ConfigurationDraft) => void;
  refreshing: boolean;
  onSave: (value: ConfiguracionCurso) => Promise<void>;
}) {
  const baseline = draft?.baseline ?? initial;
  const hitos = draft?.hitos ?? initial.hitos;
  const setHitos = (next: ConfiguracionCurso["hitos"]) => onDraftChange({ baseline, hitos: next });
  const state = useSubmission();
  const [conflict, setConflict] = useState(false);
  const disabled = initial.bloqueada || state.pending || refreshing || conflict;
  const vigentes = new Set(initial.plantilla_ids ?? catalogo.plantillas.map((item) => item.id));
  const anteriores = new Set(baseline.hitos.flatMap((hito) => hito.item_ids));
  const plantillas = catalogo.plantillas.filter((item) => vigentes.has(item.id) || anteriores.has(item.id));

  return (
    <form
      className="space-y-5"
      aria-describedby="configuration-feedback"
      onSubmit={(e) => {
        e.preventDefault();
        if (disabled) return;
        void state.run(async () => {
          try {
            await onSave({ ...baseline, hitos });
          } catch (error) {
            if (error instanceof ApiError && error.status === 409) setConflict(true);
            throw error;
          }
        });
      }}
    >
      <p role="status" className="text-sm font-medium text-text-secondary">
        {initial.bloqueada ? "Configuración bloqueada: ya existen documentos o entregas en este curso y semestre." : "Configuración editable hasta la primera carga de documentos."}
      </p>
      <fieldset
        disabled={disabled}
        className="min-w-0 space-y-5"
      >
        <legend className="sr-only">Hitos y plazos</legend>
        {hitos.map((hito, index) => (
          <fieldset
            key={hito.codigo}
            className="min-w-0 space-y-4 rounded-xl border border-card-border p-4 sm:p-5"
          >
            <legend className="px-2 text-base font-semibold text-text-primary">
              {nombresHito[hito.codigo]}
            </legend>
            <label className="block max-w-sm space-y-2 text-sm text-text-secondary">
              Fecha límite (hora de Perú)
              <input
                type="datetime-local"
                required
                aria-label={`${nombresHito[hito.codigo]} · Fecha límite (hora de Perú)`}
                className={input}
                value={limaInput(hito.fecha_limite)}
                onChange={(e) => {
                  if (!e.target.value) return;
                  const [date, time] = e.target.value.split("T");
                  setHitos(
                    hitos.map((h, i) =>
                      i === index
                        ? { ...h, fecha_limite: academicDeadline(date, time) }
                        : h,
                    ),
                  );
                }}
              />
            </label>
            <div className="grid gap-x-6 gap-y-2 lg:grid-cols-2">
              {plantillas.map((item) => (
                <Checkbox
                  key={item.id}
                  className="min-h-11 text-sm text-text-primary"
                  isSelected={hito.item_ids.includes(item.id)}
                  isDisabled={
                    disabled ||
                    (hito.codigo === "cierre" && !item.es_oficial && item.obligatoria && vigentes.has(item.id) && hito.item_ids.includes(item.id))
                  }
                  onChange={(selected) =>
                    setHitos(
                      hitos.map((h, i) =>
                        i === index
                          ? {
                              ...h,
                              item_ids: selected
                                ? [...h.item_ids, item.id]
                                : h.item_ids.filter((id) => id !== item.id),
                            }
                          : h,
                      ),
                    )
                  }
                >
                  <span>
                    {item.nombre}
                    {!vigentes.has(item.id) && " (catálogo anterior)"}
                    <span className="block text-xs text-text-tertiary">
                      {item.obligatoria ? "Obligatorio" : "Opcional"}{" "}
                      · {item.tipos_permitidos.toUpperCase()}
                    </span>
                  </span>
                </Checkbox>
              ))}
            </div>
          </fieldset>
        ))}
        <Button type="submit" isDisabled={disabled}>
          {state.pending ? "Guardando…" : "Guardar configuración"}
        </Button>
      </fieldset>
      <div
        id="configuration-feedback"
        aria-live="polite"
        className="text-sm text-text-secondary"
      >
        {state.error && (
          <p role="alert" className="text-badge-warning-text">
            {state.error}
          </p>
        )}
        {(draft || conflict) && <p>Pulsa Actualizar para cargar la configuración vigente y descartar el borrador.</p>}
        {state.completed && "Configuración guardada."}
      </div>
    </form>
  );
}
