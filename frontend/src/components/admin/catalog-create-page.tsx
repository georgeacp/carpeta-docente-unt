"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { RequestError } from "@/components/common/request-error";
import { Card } from "@/components/tailgrids/core/card";
import { useI18n } from "@/context/i18n-context";
import { useRemoteData } from "@/hooks/use-remote-data";
import { apiFetchCatalogoAdmin } from "@/lib/api";
import type { CatalogCreationSection } from "./catalog-create-link";
import { CrearAsignacionForm } from "./crear-asignacion-form";
import { CrearPlantillaForm } from "./crear-plantilla-form";
import { CrearSemestreForm } from "./crear-semestre-form";
import { CrearUsuarioForm } from "./crear-usuario-form";

const forms = {
  asignaciones: CrearAsignacionForm,
  plantillas: CrearPlantillaForm,
  semestres: CrearSemestreForm,
  usuarios: CrearUsuarioForm,
};

export function CatalogCreatePage({ section }: { section: CatalogCreationSection }) {
  const { t } = useI18n();
  const router = useRouter();
  const { data, error, loading, reload } = useRemoteData(apiFetchCatalogoAdmin);
  const active = useRef(false);
  const listHref = "/admin/" + section;
  const Form = forms[section];

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  const returnToList = () => {
    if (active.current && window.location.pathname === listHref + "/nuevo") {
      router.replace(listHref);
    }
  };

  return (
    <div className="space-y-5 px-4 py-7 sm:px-7 lg:px-10 lg:py-9">
      <header className="space-y-2">
        <Link
          href={listHref}
          className="inline-flex min-h-10 items-center rounded-sm text-sm text-text-secondary underline underline-offset-4 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
        >
          {t("catalogCreate.backToList", { section: t("modules." + section) })}
        </Link>
        <h1 className="text-2xl font-semibold text-text-primary">
          {t("catalogCreate." + section)}
        </h1>
      </header>
      <div className="max-w-2xl space-y-4">
        {error && <RequestError error={error} onRetry={reload} stale={!!data} pending={loading} />}
        {loading && !data && (
          <p role="status" className="py-6 text-text-secondary">{t("common.loading")}</p>
        )}
        {data && (
          <Card>
            <Form catalogo={data} onCreated={returnToList} onCancel={returnToList} />
          </Card>
        )}
      </div>
    </div>
  );
}
