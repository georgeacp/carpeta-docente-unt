"use client";

import { Dialog } from "@/components/common/dialog";
import { Badge } from "@/components/tailgrids/core/badge";
import { Button } from "@/components/tailgrids/core/button";
import {
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/tailgrids/core/dialog";
import {
  InputGroup,
  InputGroupButton,
  InputGroupInput,
} from "@/components/tailgrids/core/input-group";
import { Label } from "@/components/tailgrids/core/label";
import { TextField } from "@/components/tailgrids/core/text-field";
import { useAuth } from "@/context/auth-context";
import { useSubmission } from "@/hooks/use-submission";
import { apiCambiarContrasena } from "@/lib/api";
import { Eye, EyeDisabled } from "@tailgrids/icons";
import { useState } from "react";
import { FieldError, Form } from "react-aria-components";
import { toast } from "sonner";
import { type SecurityItemId, securityItems } from "./data";

const nombresRol = {
  docente: "Docente",
  revisor: "Director de Escuela",
  admin: "Administrador",
} as const;

export default function SecurityPage() {
  const { usuario, updateSessionToken, logoutAllSessions } = useAuth();
  const state = useSubmission();
  const sessionsState = useSubmission();

  const [openModal, setOpenModal] = useState<SecurityItemId | null>(null);
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordUpdated, setPasswordUpdated] = useState(false);

  if (!usuario) return null;

  const openSecurityModal = (id: SecurityItemId) => {
    if (id === "password") {
      state.clearError();
      setActual("");
      setNueva("");
      setConfirmacion("");
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
    } else if (id === "sessions") {
      sessionsState.clearError();
    }
    setOpenModal(id);
  };

  const handlePasswordSubmit = async (event: React.FormEvent) => {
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
      setPasswordUpdated(true);
      setOpenModal(null);
      if (sesionConservada) {
        toast.success(res.mensaje);
      }
    });
  };

  const handleRevokeAll = async () => {
    await sessionsState.run(async () => {
      if (await logoutAllSessions()) {
        setOpenModal(null);
        toast.success("Se cerraron todas las sesiones activas de tu cuenta.");
      } else {
        toast.error(
          "No se pudo confirmar el cierre de todas las sesiones. Vuelve a iniciar sesión para intentarlo.",
        );
      }
    });
  };

  const browserLabel =
    typeof navigator !== "undefined" && navigator.userAgent
      ? navigator.userAgent.includes("Edg/")
        ? "Microsoft Edge"
        : navigator.userAgent.includes("Chrome/")
          ? "Google Chrome"
          : navigator.userAgent.includes("Firefox/")
            ? "Mozilla Firefox"
            : "Navegador actual"
      : "Navegador actual";

  return (
    <section aria-label="Seguridad y contraseña">
      <h2 className="text-xl leading-7 font-semibold text-text-primary">Seguridad</h2>

      {passwordUpdated && (
        <div
          aria-live="polite"
          className="mt-4 rounded-lg border border-badge-success-background bg-badge-success-background/60 px-4 py-3 text-sm text-badge-success-text"
        >
          Contraseña actualizada. Las demás sesiones han sido revocadas.
        </div>
      )}

      <div className="mt-6 space-y-2 divide-y divide-card-border">
        {securityItems.map(({ id, icon: Icon, title, description, actionLabel }) => (
          <div
            key={id}
            className="flex flex-col gap-4 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 items-start gap-3">
              <div
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-background-gray-secondary_alt text-icon-secondary"
              >
                <Icon />
              </div>

              <div className="min-w-0">
                <p className="text-sm leading-5 font-medium text-text-primary">{title}</p>
                <p className="mt-1 text-xs leading-4 text-text-tertiary">{description}</p>
              </div>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11 shrink-0 self-start rounded-md px-2 text-sm font-medium text-brand-600 hover:bg-transparent hover:text-brand-500 sm:self-center"
              onPress={() => openSecurityModal(id)}
            >
              {actionLabel}
            </Button>
          </div>
        ))}
      </div>

      {/* Modal: Cambiar contraseña */}
      <Dialog
        isOpen={openModal === "password"}
        onOpenChange={(open) => {
          if (!open && !state.pending) setOpenModal(null);
        }}
        isDismissable={!state.pending}
        className="max-w-108.75 p-0 sm:p-0"
      >
        <Form
          onSubmit={handlePasswordSubmit}
          aria-busy={state.pending}
          aria-describedby="security-password-feedback"
        >
          <DialogHeader className="gap-1 border-b border-card-border py-4 pr-14 pl-5">
            <DialogTitle className="text-xl leading-7">Cambiar contraseña</DialogTitle>
            <DialogDescription className="text-sm text-text-tertiary">
              Al actualizar tu contraseña se cerrarán las demás sesiones de {usuario.email}.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-4 px-5 py-4">
            <fieldset disabled={state.pending} className="min-w-0 space-y-4">
              <legend className="sr-only">Actualizar contraseña</legend>

              <TextField
                className="gap-1.5"
                value={actual}
                onChange={setActual}
                required
                validate={(value) => (!value ? "Ingresa tu contraseña actual." : null)}
              >
                <Label htmlFor="sec-current-password">Contraseña actual</Label>
                <InputGroup className="min-h-11">
                  <InputGroupInput
                    id="sec-current-password"
                    type={showCurrentPassword ? "text" : "password"}
                    placeholder="Ingresa tu contraseña actual"
                    autoComplete="current-password"
                  />
                  <InputGroupButton
                    size="icon-sm"
                    className="mr-1"
                    onPress={() => setShowCurrentPassword((prev) => !prev)}
                    aria-label={showCurrentPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  >
                    {showCurrentPassword ? (
                      <EyeDisabled className="size-5" />
                    ) : (
                      <Eye className="size-5" />
                    )}
                  </InputGroupButton>
                </InputGroup>
                <FieldError className="text-sm text-badge-error-text" />
              </TextField>

              <TextField
                className="gap-1.5"
                value={nueva}
                onChange={setNueva}
                required
                validate={(value) =>
                  !value
                    ? "Ingresa una nueva contraseña."
                    : value.length < 12
                      ? "La nueva contraseña debe tener al menos 12 caracteres."
                      : null
                }
              >
                <Label htmlFor="sec-new-password">Nueva contraseña (mínimo 12 caracteres)</Label>
                <InputGroup className="min-h-11">
                  <InputGroupInput
                    id="sec-new-password"
                    type={showNewPassword ? "text" : "password"}
                    placeholder="Elige una nueva contraseña"
                    minLength={12}
                    autoComplete="new-password"
                  />
                  <InputGroupButton
                    size="icon-sm"
                    className="mr-1"
                    onPress={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  >
                    {showNewPassword ? (
                      <EyeDisabled className="size-5" />
                    ) : (
                      <Eye className="size-5" />
                    )}
                  </InputGroupButton>
                </InputGroup>
                <FieldError className="text-sm text-badge-error-text" />
              </TextField>

              <TextField
                className="gap-1.5"
                value={confirmacion}
                onChange={setConfirmacion}
                required
                validate={(value) =>
                  !value
                    ? "Confirma la nueva contraseña."
                    : value.length < 12
                      ? "La confirmación debe tener al menos 12 caracteres."
                      : null
                }
              >
                <Label htmlFor="sec-confirm-password">Confirmar nueva contraseña</Label>
                <InputGroup className="min-h-11">
                  <InputGroupInput
                    id="sec-confirm-password"
                    type={showConfirmPassword ? "text" : "password"}
                    placeholder="Vuelve a ingresar tu nueva contraseña"
                    minLength={12}
                    autoComplete="new-password"
                  />
                  <InputGroupButton
                    size="icon-sm"
                    className="mr-1"
                    onPress={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  >
                    {showConfirmPassword ? (
                      <EyeDisabled className="size-5" />
                    ) : (
                      <Eye className="size-5" />
                    )}
                  </InputGroupButton>
                </InputGroup>
                <FieldError className="text-sm text-badge-error-text" />
              </TextField>
            </fieldset>

            <div id="security-password-feedback" aria-live="polite" className="text-sm">
              {state.error && (
                <p role="alert" className="text-badge-warning-text">
                  {state.error}
                </p>
              )}
            </div>
          </DialogBody>

          <DialogFooter className="border-t border-card-border px-5 py-4">
            <Button
              type="button"
              appearance="outline"
              size="lg"
              className="min-h-11 px-3.5 text-sm"
              isDisabled={state.pending}
              onPress={() => setOpenModal(null)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              size="lg"
              className="min-h-11 px-3.5 text-sm"
              isDisabled={state.pending}
            >
              {state.pending ? "Actualizando…" : "Actualizar contraseña"}
            </Button>
          </DialogFooter>
        </Form>
      </Dialog>

      {/* Modal: Sesiones activas */}
      <Dialog
        isOpen={openModal === "sessions"}
        onOpenChange={(open) => {
          if (!open && !sessionsState.pending) setOpenModal(null);
        }}
        isDismissable={!sessionsState.pending}
        className="max-w-120 p-0 sm:p-0"
      >
        <DialogHeader className="gap-1 border-b border-card-border py-4 pr-14 pl-5">
          <DialogTitle className="text-xl leading-7">Sesiones activas</DialogTitle>
          <DialogDescription className="text-sm text-text-tertiary">
            Administra el acceso activo de tu cuenta institucional.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4 px-5 py-4">
          <div className="space-y-2 rounded-lg border border-card-border bg-background-gray-primary/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-text-primary">{browserLabel}</p>
              <Badge color="success" size="sm">
                Activa en este navegador
              </Badge>
            </div>
            <p className="text-xs text-text-secondary break-all">
              {usuario.email} · {nombresRol[usuario.rol]}
            </p>
          </div>

          <p className="text-xs leading-5 text-text-tertiary">
            Al revocar las sesiones, el servidor invalidará de inmediato cualquier token emitido
            previamente y deberás volver a iniciar sesión.
          </p>

          {sessionsState.error && (
            <p role="alert" className="text-sm text-badge-warning-text">
              {sessionsState.error}
            </p>
          )}
        </DialogBody>

        <DialogFooter className="border-t border-card-border px-5 py-4">
          <Button
            type="button"
            appearance="outline"
            size="lg"
            className="min-h-11 px-3.5 text-sm"
            isDisabled={sessionsState.pending}
            onPress={() => setOpenModal(null)}
          >
            Cerrar
          </Button>
          <Button
            type="button"
            variant="danger"
            appearance="outline"
            size="lg"
            className="min-h-11 px-3.5 text-sm"
            isDisabled={sessionsState.pending}
            onPress={() => void handleRevokeAll()}
          >
            {sessionsState.pending
              ? "Cerrando sesiones…"
              : "Cerrar sesión en todos los dispositivos"}
          </Button>
        </DialogFooter>
      </Dialog>

      {/* Modal: Autenticación en dos pasos */}
      <Dialog
        isOpen={openModal === "two-factor"}
        onOpenChange={(open) => {
          if (!open) setOpenModal(null);
        }}
        isDismissable
        className="max-w-115 p-0 sm:p-0"
      >
        <DialogHeader className="gap-1 border-b border-card-border py-4 pr-14 pl-5">
          <DialogTitle className="text-xl leading-7">Autenticación en dos pasos</DialogTitle>
          <DialogDescription className="text-sm text-text-tertiary">
            Estado de la verificación adicional de acceso.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3 px-5 py-4">
          <Badge color="warning" size="sm">
            No disponible en esta versión
          </Badge>
          <p className="text-sm leading-6 text-text-secondary">
            El acceso institucional a Carpeta Docente UNT utiliza únicamente tus credenciales
            registradas y tokens de sesión revocables desde el servidor.
          </p>
        </DialogBody>

        <DialogFooter className="border-t border-card-border px-5 py-4">
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="min-h-11 px-3.5 text-sm"
            onPress={() => setOpenModal(null)}
          >
            Entendido
          </Button>
        </DialogFooter>
      </Dialog>

      {/* Modal: Actividad de inicio de sesión */}
      <Dialog
        isOpen={openModal === "activity"}
        onOpenChange={(open) => {
          if (!open) setOpenModal(null);
        }}
        isDismissable
        className="max-w-115 p-0 sm:p-0"
      >
        <DialogHeader className="gap-1 border-b border-card-border py-4 pr-14 pl-5">
          <DialogTitle className="text-xl leading-7">Actividad de inicio de sesión</DialogTitle>
          <DialogDescription className="text-sm text-text-tertiary">
            Resumen del acceso verificado en este navegador.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3 px-5 py-4">
          <div className="space-y-1 rounded-lg border border-card-border bg-background-gray-primary/60 p-4">
            <p className="text-sm font-medium text-text-primary">Sesión verificada</p>
            <p className="text-xs text-text-secondary break-all">
              {usuario.email} · {browserLabel}
            </p>
          </div>
          <p className="text-xs leading-5 text-text-tertiary">
            El historial centralizado de inicios de sesión multidispositivo aún no se registra en el
            servidor institucional.
          </p>
        </DialogBody>

        <DialogFooter className="border-t border-card-border px-5 py-4">
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="min-h-11 px-3.5 text-sm"
            onPress={() => setOpenModal(null)}
          >
            Entendido
          </Button>
        </DialogFooter>
      </Dialog>
    </section>
  );
}
