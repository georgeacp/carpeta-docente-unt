"use client";

import Link from "next/link";
import { useI18n } from "@/context/i18n-context";

const secciones = ["resumen", "usuarios", "cursos", "semestres", "asignaciones", "plantillas", "configuracion", "reportes"] as const;
export type AdminSection = (typeof secciones)[number];

export function AdminNavigation({ section }: { section: AdminSection }) {
  const { t } = useI18n();
  return (
    <nav aria-label={t("modules.adminNav")} className="flex flex-wrap gap-2">
      {secciones.map((item) => (
        <Link
          key={item}
          aria-current={section === item ? "page" : undefined}
          href={item === "resumen" ? "/admin" : `/admin/${item}`}
          className={`inline-flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-medium ${section === item ? "bg-brand-100 text-brand-600" : "text-text-secondary hover:bg-background-gray-primary"}`}
        >
          {t(`modules.${item}`)}
        </Link>
      ))}
    </nav>
  );
}
