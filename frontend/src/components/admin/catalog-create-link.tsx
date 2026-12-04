"use client";

import Link from "next/link";
import { buttonStyles } from "@/components/tailgrids/core/button";
import { useI18n } from "@/context/i18n-context";
import { cn } from "@/utils/cn";

export type CatalogCreationSection = "usuarios" | "semestres" | "asignaciones" | "plantillas";

export function CatalogCreateLink({ section }: { section: CatalogCreationSection }) {
  const { t } = useI18n();

  return (
    <Link
      href={"/admin/" + section + "/nuevo"}
      className={cn(buttonStyles({ size: "xl" }), "w-full sm:w-auto")}
    >
      {t("catalogCreate." + section)}
    </Link>
  );
}
