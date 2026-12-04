"use client";

import { createContext, type FormEventHandler, type ReactNode, useContext, useLayoutEffect } from "react";
import { Button } from "@/components/tailgrids/core/button";
import { useI18n } from "@/context/i18n-context";

export const adminInputClass =
  "min-h-11 w-full rounded-lg border border-input-border bg-input-background px-3 py-2 text-base text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:text-sm";

interface AdminFormProps {
  id: string;
  className?: string;
  onSubmit: FormEventHandler<HTMLFormElement>;
  state: { pending: boolean; error: string };
  children: ReactNode;
}

export const AdminFormPending = createContext<((pending: boolean) => void) | null>(null);

export function AdminForm({ id, className, onSubmit, state, children }: AdminFormProps) {
  const reportPending = useContext(AdminFormPending);
  useLayoutEffect(() => {
    reportPending?.(state.pending);
  }, [reportPending, state.pending]);

  return (
    <form id={id} className={className} onSubmit={onSubmit} aria-busy={state.pending} aria-describedby={`${id}-feedback`}>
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
      <div id={`${id}-feedback`} className="empty:hidden mt-3 text-sm text-text-secondary">
        {state.error && <p role="alert" className="text-badge-warning-text">{state.error}</p>}
        {state.pending && <p role="status">Guardando…</p>}
      </div>
    </form>
  );
}

export function AdminCreateActions({
  onCancel,
  children,
}: {
  onCancel: () => void;
  children: ReactNode;
}) {
  const { t } = useI18n();

  return (
    <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
      <Button type="button" size="xl" appearance="outline" onPress={onCancel}>
        {t("common.cancel")}
      </Button>
      <Button type="submit" size="xl">{children}</Button>
    </div>
  );
}
