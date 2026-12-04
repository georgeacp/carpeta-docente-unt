"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/context/auth-context";
import { useSubmission } from "@/hooks/use-submission";
import { apiCambiarContrasena } from "@/lib/api";
import { Button } from "@/components/tailgrids/core/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/tailgrids/core/card";

const inputClass =
  "min-h-11 w-full rounded-lg border border-input-border bg-input-background px-3 py-2 text-base text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:text-sm";

export default function SecurityPage() {
  const { usuario, updateSessionToken, logoutAllSessions } = useAuth();
  const state = useSubmission();
  const sessionsState = useSubmission();
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    await state.run(async () => {
      if (nueva.length < 12) {
        throw new Error("La nueva contraseña debe tener al menos 12 caracteres.");
      }
      if (nueva !== confirmacion) {
        throw new Error("La confirmación no coincide con la nueva contraseña.");
      }
      const tokenInicial = localStorage.getItem("unt_jwt_token");
      const res = await apiCambiarContrasena(actual, nueva);
      const sesionConservada = updateSessionToken(
        res.access_token,
        res.usuario,
        tokenInicial,
      );
      setActual("");
      setNueva("");
      setConfirmacion("");
      if (sesionConservada) {
        toast.success(res.mensaje);
      }
    });
  };

  const handleRevokeAll = async () => {
    await sessionsState.run(async () => {
      if (await logoutAllSessions()) {
        toast.success("Se cerraron todas las sesiones activas de tu cuenta.");
      } else {
        toast.error("No se pudo confirmar el cierre de todas las sesiones. Vuelve a iniciar sesión para intentarlo.");
      }
    });
  };

  if (!usuario) return null;

  return (
    <section aria-label="Seguridad y contraseña" className="max-w-2xl space-y-6">
      <Card>
        <CardHeader className="mb-4">
          <CardTitle>Cambiar contraseña</CardTitle>
          <CardDescription>
            Al actualizar tu contraseña se cerrarán automáticamente las demás sesiones activas de tu cuenta ({usuario.email}).
          </CardDescription>
        </CardHeader>
        <form
          onSubmit={handleSubmit}
          aria-busy={state.pending}
          aria-describedby="security-feedback"
          className="space-y-4"
        >
          <fieldset disabled={state.pending} className="min-w-0 space-y-4">
            <legend className="sr-only">Actualizar contraseña</legend>
            <div>
              <label
                htmlFor="sec-current-password"
                className="mb-1 block text-sm font-medium text-text-secondary"
              >
                Contraseña actual
              </label>
              <input
                id="sec-current-password"
                type="password"
                autoComplete="current-password"
                required
                value={actual}
                onChange={(e) => setActual(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label
                htmlFor="sec-new-password"
                className="mb-1 block text-sm font-medium text-text-secondary"
              >
                Nueva contraseña (mínimo 12 caracteres)
              </label>
              <input
                id="sec-new-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                value={nueva}
                onChange={(e) => setNueva(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label
                htmlFor="sec-confirm-password"
                className="mb-1 block text-sm font-medium text-text-secondary"
              >
                Confirmar nueva contraseña
              </label>
              <input
                id="sec-confirm-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                value={confirmacion}
                onChange={(e) => setConfirmacion(e.target.value)}
                className={inputClass}
              />
            </div>
            <Button
              type="submit"
              variant="primary"
              size="md"
              className="min-h-11 w-full sm:w-auto"
            >
              {state.pending ? "Actualizando…" : "Actualizar contraseña"}
            </Button>
          </fieldset>
          <div id="security-feedback" aria-live="polite" className="text-sm text-text-secondary">
            {state.error ? (
              <p role="alert" className="text-badge-warning-text">
                {state.error}
              </p>
            ) : state.completed ? (
              <p>Contraseña actualizada. Las demás sesiones han sido revocadas.</p>
            ) : null}
          </div>
        </form>
      </Card>

      <Card>
        <CardHeader className="mb-4">
          <CardTitle>Sesiones activas</CardTitle>
          <CardDescription>
            Cierra tu sesión en todos los dispositivos y revoca en el servidor cualquier token emitido anteriormente.
          </CardDescription>
        </CardHeader>
        <div className="space-y-3" aria-live="polite">
          <Button
            type="button"
            variant="danger"
            appearance="outline"
            className="min-h-11"
            isDisabled={sessionsState.pending}
            onPress={() => void handleRevokeAll()}
          >
            {sessionsState.pending
              ? "Cerrando sesiones…"
              : "Cerrar sesión en todos los dispositivos"}
          </Button>
          {sessionsState.error && (
            <p role="alert" className="text-sm text-badge-warning-text">
              {sessionsState.error}
            </p>
          )}
        </div>
      </Card>
    </section>
  );
}
