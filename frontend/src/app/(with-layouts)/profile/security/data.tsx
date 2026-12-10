import { ClockCircleIcon, DisplayIcon, LockIcon, ShieldCheckIcon } from "./icons";

export type SecurityItemId = "password" | "two-factor" | "sessions" | "activity";

export const securityItems = [
  {
    id: "password" as SecurityItemId,
    icon: LockIcon,
    title: "Contraseña actual",
    description: "Cambia tu contraseña institucional para mantener tu cuenta protegida",
    actionLabel: "Cambiar",
  },
  {
    id: "two-factor" as SecurityItemId,
    icon: ShieldCheckIcon,
    title: "Autenticación en dos pasos",
    description: "Activa la verificación adicional para reforzar la seguridad de acceso",
    actionLabel: "Activar",
  },
  {
    id: "sessions" as SecurityItemId,
    icon: DisplayIcon,
    title: "Sesiones activas",
    description: "Consulta y revoca las sesiones abiertas en tus dispositivos",
    actionLabel: "Administrar",
  },
  {
    id: "activity" as SecurityItemId,
    icon: ClockCircleIcon,
    title: "Actividad de inicio de sesión",
    description: "Revisa los accesos recientes registrados en tu cuenta",
    actionLabel: "Ver historial",
  },
] as const;
