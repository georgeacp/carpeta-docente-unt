"use client";

import { useState } from "react";
import { useSubmission } from "@/hooks/use-submission";
import { academicDeadline, extractLimaDateAndTime, formatAcademicDeadline } from "@/lib/academic-dates";
import { Button } from "@/components/tailgrids/core/button";
import { Dialog, DialogTitle } from "@/components/tailgrids/core/dialog";

export interface ProrrogaHitoOption {
  id?: number | null;
  codigo: "inicio" | "seguimiento" | "cierre";
  nombre: string;
  fecha_limite: string;
  disabled?: boolean;
}

interface ProrrogaDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  hitos: ProrrogaHitoOption[];
  onSubmit: (payload: {
    hitoId?: number | null;
    hitoCodigo: "inicio" | "seguimiento" | "cierre";
    fechaLimiteNueva: string;
    motivo: string;
  }) => Promise<void>;
}

const inputClass =
  "min-h-11 w-full rounded-lg border border-input-border bg-input-background px-3 py-2 text-base text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:text-sm";

function suggestNextWeekLima(isoUtc: string) {
  const base = new Date(isoUtc);
  const plus7 = Number.isNaN(base.getTime())
    ? new Date(Date.now() + 7 * 86400_000)
    : new Date(base.getTime() + 7 * 86400_000);
  return extractLimaDateAndTime(plus7.toISOString());
}

export function ProrrogaDialog(props: ProrrogaDialogProps) {
  return props.isOpen ? <OpenProrrogaDialog {...props} /> : null;
}

function OpenProrrogaDialog({
  isOpen,
  onOpenChange,
  title,
  subtitle,
  hitos,
  onSubmit,
}: ProrrogaDialogProps) {
  const state = useSubmission();

  return (
    <Dialog
      isOpen={isOpen}
      showCloseButton={!state.pending}
      onOpenChange={(open) => {
        if (open || !state.pending) onOpenChange(open);
      }}
      className="max-h-[90vh] overflow-y-auto"
    >
      <ProrrogaDialogForm
        title={title}
        subtitle={subtitle}
        hitos={hitos}
        state={state}
        onClose={() => onOpenChange(false)}
        onSubmit={onSubmit}
      />
    </Dialog>
  );
}

function ProrrogaDialogForm({
  title,
  subtitle,
  hitos,
  state,
  onClose,
  onSubmit,
}: {
  title: string;
  subtitle?: string;
  hitos: ProrrogaHitoOption[];
  state: ReturnType<typeof useSubmission>;
  onClose: () => void;
  onSubmit: ProrrogaDialogProps["onSubmit"];
}) {
  const disponibles = hitos.filter((h) => !h.disabled);
  const inicial = disponibles[0] ?? hitos[0];
  const [codigo, setCodigo] = useState<"inicio" | "seguimiento" | "cierre">(
    inicial?.codigo ?? "inicio",
  );
  const sugerido = suggestNextWeekLima(inicial?.fecha_limite ?? new Date().toISOString());
  const [fecha, setFecha] = useState(sugerido.date);
  const [hora, setHora] = useState(sugerido.time || "23:59");
  const [motivo, setMotivo] = useState("");

  const hitoActual = hitos.find((h) => h.codigo === codigo) ?? inicial;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await state.run(async () => {
      if (motivo.trim().length < 5) {
        throw new Error("Indique un motivo de prórroga de al menos 5 caracteres.");
      }
      await onSubmit({
        hitoId: hitoActual?.id,
        hitoCodigo: codigo,
        fechaLimiteNueva: academicDeadline(fecha, hora),
        motivo: motivo.trim(),
      });
      onClose();
    });
  };

  return (
    <>
      <DialogTitle>{title}</DialogTitle>
      {subtitle && <p className="mt-2 text-sm text-text-secondary">{subtitle}</p>}
      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="prorroga-hito" className="mb-1 block text-sm font-medium text-text-secondary">
            Hito de entrega
          </label>
          <select
            id="prorroga-hito"
            value={codigo}
            onChange={(e) => {
              const nextCodigo = e.target.value as "inicio" | "seguimiento" | "cierre";
              setCodigo(nextCodigo);
              const nextHito = hitos.find((h) => h.codigo === nextCodigo);
              if (nextHito) {
                const nextSugerido = suggestNextWeekLima(nextHito.fecha_limite);
                setFecha(nextSugerido.date);
                setHora(nextSugerido.time || "23:59");
              }
            }}
            className={inputClass}
          >
            {hitos.map((h) => (
              <option key={h.codigo} value={h.codigo} disabled={h.disabled}>
                {h.nombre}
                {h.disabled ? " (ya aprobado)" : ""}
              </option>
            ))}
          </select>
          {hitoActual && (
            <p className="mt-1 text-xs text-text-tertiary">
              Plazo vigente actual: {formatAcademicDeadline(hitoActual.fecha_limite)} (Perú)
            </p>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="prorroga-fecha" className="mb-1 block text-sm font-medium text-text-secondary">
              Nueva fecha límite (Perú)
            </label>
            <input
              id="prorroga-fecha"
              type="date"
              required
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="prorroga-hora" className="mb-1 block text-sm font-medium text-text-secondary">
              Nueva hora límite (Perú)
            </label>
            <input
              id="prorroga-hora"
              type="time"
              required
              value={hora}
              onChange={(e) => setHora(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <div>
          <label htmlFor="prorroga-motivo" className="mb-1 block text-sm font-medium text-text-secondary">
            Motivo de la prórroga
          </label>
          <textarea
            id="prorroga-motivo"
            rows={3}
            required
            minLength={5}
            maxLength={1000}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ejemplo: Reprogramación de evaluaciones parciales autorizada por Dirección."
            className="w-full rounded-lg border border-input-border bg-input-background px-3 py-2 text-base text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:text-sm"
          />
        </div>
        {state.error && (
          <p role="alert" className="text-sm text-badge-warning-text">
            {state.error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="ghost"
            className="min-h-11"
            isDisabled={state.pending}
            onPress={onClose}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            className="min-h-11"
            isDisabled={state.pending || disponibles.length === 0}
          >
            {state.pending ? "Registrando…" : "Otorgar prórroga"}
          </Button>
        </div>
      </form>
    </>
  );
}
