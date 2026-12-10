"use client";

import { Toggle } from "@/components/tailgrids/core/toggle";
import { useAuth } from "@/context/auth-context";
import {
  parseProfilePreferences,
  type ProfileNotificationPreferences,
  readProfilePreferencesRaw,
  saveProfilePreferences,
  subscribeProfilePreferences,
} from "@/lib/profile-preferences";
import { useMemo, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

const notificationSettings: ReadonlyArray<{
  id: keyof ProfileNotificationPreferences;
  label: string;
  description: string;
}> = [
  {
    id: "observacionesDocumentales",
    label: "Observaciones documentales",
    description:
      "Avisos cuando el Director de Escuela registre o actualice observaciones en tus documentos.",
  },
  {
    id: "entregasYDictamenes",
    label: "Entregas y dictámenes",
    description:
      "Confirmaciones al presentar entregas parciales o finales y recibir dictámenes.",
  },
  {
    id: "recordatoriosPlazos",
    label: "Recordatorios de plazos",
    description:
      "Alertas próximas al vencimiento de hitos de entrega o prórrogas vigentes.",
  },
  {
    id: "avisosCorreo",
    label: "Avisos por correo institucional",
    description: "Resumen de novedades académicas para tu cuenta institucional.",
  },
  {
    id: "alertasSeguridad",
    label: "Alertas de seguridad",
    description: "Notificaciones ante cambios de contraseña o cierre de sesiones activas.",
  },
];

export default function NotificationPage() {
  const { usuario } = useAuth();
  const [statusMessage, setStatusMessage] = useState("");

  const rawPrefs = useSyncExternalStore(
    subscribeProfilePreferences,
    () => readProfilePreferencesRaw(usuario?.id),
    () => null,
  );
  const savedPrefs = useMemo(() => parseProfilePreferences(rawPrefs), [rawPrefs]);

  if (!usuario) return null;

  const handleToggle = (
    id: keyof ProfileNotificationPreferences,
    label: string,
    checked: boolean,
  ) => {
    const nextPrefs = {
      ...savedPrefs,
      notifications: {
        ...savedPrefs.notifications,
        [id]: checked,
      },
    };
    if (saveProfilePreferences(usuario.id, nextPrefs)) {
      const message = `${label}: ${checked ? "activada" : "desactivada"}.`;
      setStatusMessage(message);
      toast.success(message);
    } else {
      const message = "No se pudo guardar la preferencia en este navegador.";
      setStatusMessage(message);
      toast.error(message);
    }
  };

  return (
    <section aria-label="Preferencias de notificaciones">
      <div className="mb-4 space-y-1">
        <h2 className="text-xl leading-7 font-semibold text-text-primary">Notificaciones</h2>
        <p className="text-xs leading-4 text-text-tertiary">
          Preferencias guardadas en este navegador para tu cuenta institucional.
        </p>
      </div>

      <div className="divide-y divide-border-secondary-alt">
        {notificationSettings.map(({ id, label, description }) => (
          <div key={id} className="flex items-center justify-between gap-4 py-5">
            <div className="min-w-0 space-y-1">
              <span
                id={`${id}-label`}
                className="block text-sm leading-5 font-medium text-text-primary"
              >
                {label}
              </span>
              <span className="block text-xs leading-4 text-text-tertiary">{description}</span>
            </div>

            <Toggle
              aria-labelledby={`${id}-label`}
              checked={savedPrefs.notifications[id]}
              onChange={(event) => handleToggle(id, label, event.target.checked)}
              size="md"
              className="shrink-0"
            />
          </div>
        ))}
      </div>

      <p aria-live="polite" className="sr-only">
        {statusMessage}
      </p>
    </section>
  );
}
