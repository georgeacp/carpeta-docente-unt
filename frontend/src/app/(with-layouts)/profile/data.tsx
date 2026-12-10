import { BellIcon, ShieldCheckIcon, UserIcon } from "./icons";

export const tabsItems = [
  {
    href: "/profile/account",
    icon: <UserIcon />,
    title: "Cuenta",
    description: "Gestiona tus datos personales e institucionales",
  },
  {
    href: "/profile/security",
    icon: <ShieldCheckIcon />,
    title: "Seguridad",
    description: "Configura tu contraseña, sesiones y acceso",
  },
  {
    href: "/profile/notification",
    icon: <BellIcon />,
    title: "Notificaciones",
    description: "Personaliza tus preferencias de aviso",
  },
];
