"use client";

import { createContext, type FormEventHandler, type ReactNode, useContext, useLayoutEffect } from "react";
import { PendingButton } from "@/components/common/pending-button";
import { Button } from "@/components/tailgrids/core/button";

export const adminInputClass =
  "min-h-11 w-full rounded-lg border border-input-border bg-input-background px-3 py-2 text-base text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:text-sm";

interface AdminFormProps {
  id: string;
  onSubmit: FormEventHandler<HTMLFormElement>;
  state: { pending: boolean; error: string };
  onCancel: () => void;
  submitLabel: string;
  pendingLabel: string;
  children: ReactNode;
}

export const AdminFormPending = createContext<((pending: boolean) => void) | null>(null);

export function AdminForm({ id, onSubmit, state, onCancel, submitLabel, pendingLabel, children }: AdminFormProps) {
  const reportPending = useContext(AdminFormPending);
  useLayoutEffect(() => {
    reportPending?.(state.pending);
  }, [reportPending, state.pending]);

  return (
    <form id={id} onSubmit={onSubmit} aria-describedby={`${id}-feedback`}>
      <fieldset disabled={state.pending} className="min-w-0 space-y-4">
        <legend className="sr-only">
          {id === "asignacion"
            ? "Asignar carga lectiva"
            : id === "curso"
              ? "Registrar curso"
              : id === "usuario"
                ? "Registrar usuario"
                : id === "plantilla"
                  ? "Registrar ítem documental"
                  : "Crear semestre"}
        </legend>
        {children}
      </fieldset>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" size="xl" variant="ghost" isDisabled={state.pending} onPress={onCancel}>
          Cancelar
        </Button>
        <PendingButton type="submit" size="xl" isPending={state.pending} pendingLabel={pendingLabel}>
          {submitLabel}
        </PendingButton>
      </div>
      <p role="status" aria-atomic="true" className="sr-only">{state.pending ? pendingLabel : ""}</p>
      <div id={`${id}-feedback`} className="empty:hidden mt-3 text-sm text-text-secondary">
        {state.error && <p role="alert" className="text-badge-warning-text">{state.error}</p>}
      </div>
    </form>
  );
}
