import React from "react";
import {
  BarChart2, Book4, Calendar, Copy1, DashboardSquare1, Envelope1, FileText, FileTextMultiple,
  Folder1, FolderPlus, Home, SlidersDoubleHorizontal, TrendUp2, UserCircle1, UserMultiple1,
} from "@tailgrids/icons";

const adminSections = {
  usuarios: UserMultiple1,
  cursos: Book4,
  semestres: Calendar,
  asignaciones: FolderPlus,
  plantillas: FileTextMultiple,
  formatos: Copy1,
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
  t?: (key: string) => string,
): NavSectionData[] {
  const tr = (key: string, fallback: string) => (t ? t(key) : fallback);

  if (rol === "docente") {
    return [
      {
        label: tr("nav.teacherStation", "ESTACIÓN DOCENTE"),
        items: [
          {
            title: tr("nav.myFoldersAndCourses", "Mis Carpetas y Cursos"),
            url: "/docente",
            icon: <Folder1 size={20} aria-hidden="true" focusable="false" />,
            items: [],
          },
          {
            title: tr("modules.formatos", "Formatos"),
            url: "/formatos",
            icon: <FileText size={20} aria-hidden="true" focusable="false" />,
            items: [],
          },
        ],
      },
      {
        label: tr("nav.accreditationAndQuality", "ACREDITACIÓN & CALIDAD"),
        items: [
          {
            title: tr("nav.myProfile", "Mi Perfil Institucional"),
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
        label: tr("nav.supervisionAndRuling", "SUPERVISIÓN Y DICTAMEN"),
        items: [
          {
            title: tr("modules.inbox", "Entregas pendientes"),
            url: "/revisor",
            icon: <Envelope1 size={20} aria-hidden="true" focusable="false" />,
            items: [],
          },
          {
            title: tr("modules.tracking", "Seguimiento"),
            url: "/revisor/seguimiento",
            icon: <TrendUp2 size={20} aria-hidden="true" focusable="false" />,
            items: [],
          },
          {
            title: tr("modules.myFolders", "Mis carpetas"),
            url: "/docente",
            icon: <Folder1 size={20} aria-hidden="true" focusable="false" />,
            items: [],
          },
          {
            title: tr("modules.formatos", "Formatos"),
            url: "/formatos",
            icon: <FileText size={20} aria-hidden="true" focusable="false" />,
            items: [],
          },
        ],
      },
      {
        label: tr("nav.institutionalControl", "CONTROL INSTITUCIONAL"),
        items: [
          {
            title: tr("nav.myProfile", "Mi Perfil Institucional"),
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
        label: tr("nav.academicAdministration", "ADMINISTRACIÓN ACADÉMICA"),
        items: [
          {
            title: tr("nav.adminConsole", "Consola Administrativa"),
            url: "/admin",
            icon: <DashboardSquare1 size={20} aria-hidden="true" focusable="false" />,
            items: [],
          },
          ...Object.entries(adminSections).map(([section, Icon]) => ({
            title: tr(`modules.${section}`, section),
            url: `/admin/${section}`,
            icon: <Icon size={20} aria-hidden="true" focusable="false" />,
            items: [],
          })),
        ],
      },
      {
        label: tr("nav.systemSection", "SISTEMA"),
        items: [
          {
            title: tr("nav.myProfile", "Mi Perfil Institucional"),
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
      label: tr("nav.systemAccess", "ACCESO AL SISTEMA"),
      items: [
        {
          title: tr("nav.login", "Iniciar Sesión"),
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
