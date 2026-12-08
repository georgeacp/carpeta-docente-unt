import { titulosCatalogo } from "@/lib/academic-labels";
import React from "react";
import {
  BarChart2, Book4, Calendar, DashboardSquare1, Envelope1, FileText, FileTextMultiple,
  Folder1, FolderPlus, Home, SlidersDoubleHorizontal, TrendUp2, UserCircle1, UserMultiple1,
} from "@tailgrids/icons";

const adminSections = {
  usuarios: UserMultiple1,
  cursos: Book4,
  semestres: Calendar,
  asignaciones: FolderPlus,
  plantillas: FileTextMultiple,
  configuracion: SlidersDoubleHorizontal,
  reportes: BarChart2,
};

export interface NavChildItem {
  title: string;
  url: string;
}

export interface NavItemData {
  title: string;
  url?: string;
  icon?: React.ReactNode;
  items?: NavChildItem[];
}

export interface NavSectionData {
  label: string;
  items: NavItemData[];
}

export function getNavDataByRole(
  rol?: string | null,
): NavSectionData[] {
  if (rol === "docente") {
    return [
      {
        label: "Docencia",
        items: [
          {
            title: "Mis carpetas",
            url: "/docente",
            icon: <Folder1 size={20} aria-hidden="true" focusable="false" />,
            items: [],
          },
          {
            title: "Ítems documentales",
            url: "/items-documentales",
            icon: <FileText size={20} aria-hidden="true" focusable="false" />,
            items: [],
          },
        ],
      },
      {
        label: "Cuenta",
        items: [
          {
            title: "Mi perfil",
            url: "/profile",
            icon: <UserCircle1 size={20} aria-hidden="true" focusable="false" />,
            items: [],
          },
        ],
      },
    ];
  }

  if (rol === "revisor") {
    return [
      {
        label: "Dirección de Escuela",
        items: [
          {
            title: "Entregas pendientes",
            url: "/revisor",
            icon: <Envelope1 size={20} aria-hidden="true" focusable="false" />,
            items: [],
          },
          {
            title: "Seguimiento de carpetas",
            url: "/revisor/seguimiento",
            icon: <TrendUp2 size={20} aria-hidden="true" focusable="false" />,
            items: [],
          },
          {
            title: "Mis carpetas",
            url: "/docente",
            icon: <Folder1 size={20} aria-hidden="true" focusable="false" />,
            items: [],
          },
          {
            title: "Ítems documentales",
            url: "/items-documentales",
            icon: <FileText size={20} aria-hidden="true" focusable="false" />,
            items: [],
          },
        ],
      },
      {
        label: "Cuenta",
        items: [
          {
            title: "Mi perfil",
            url: "/profile",
            icon: <UserCircle1 size={20} aria-hidden="true" focusable="false" />,
            items: [],
          },
        ],
      },
    ];
  }

  if (rol === "admin") {
    return [
      {
        label: "Gestión académica",
        items: [
          {
            title: "Administración",
            url: "/admin",
            icon: <DashboardSquare1 size={20} aria-hidden="true" focusable="false" />,
            items: [],
          },
          ...Object.entries(adminSections).map(([section, Icon]) => ({
            title: titulosCatalogo[section as keyof typeof adminSections],
            url: `/admin/${section}`,
            icon: <Icon size={20} aria-hidden="true" focusable="false" />,
            items: [],
          })),
        ],
      },
      {
        label: "Cuenta",
        items: [
          {
            title: "Mi perfil",
            url: "/profile",
            icon: <UserCircle1 size={20} aria-hidden="true" focusable="false" />,
            items: [],
          },
        ],
      },
    ];
  }

  // Invitado o sin sesión
  return [
    {
      label: "ACCESO AL SISTEMA",
      items: [
        {
          title: "Iniciar Sesión",
          url: "/login",
          icon: <Home size={20} aria-hidden="true" focusable="false" />,
          items: [],
        },
      ],
    },
  ];
}

// Compatibilidad por defecto
export const NAV_DATA: NavSectionData[] = getNavDataByRole("docente");
