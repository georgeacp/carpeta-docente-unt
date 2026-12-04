"use client";

import { RequestError } from "@/components/common/request-error";
import { useRemoteData } from "@/hooks/use-remote-data";
import { apiFetchCatalogoAdmin } from "@/lib/api";
import { useI18n } from "@/context/i18n-context";
import { SummaryStrip } from "@/components/carpetas/summary-strip";
import { Asignaciones } from "./asignaciones";
import { Cursos } from "./cursos";
import { Usuarios } from "./usuarios";
import { Semestres } from "./semestres";
import { Plantillas } from "./plantillas";
import { Configuracion } from "./configuracion";
type CatalogSection =
  | "resumen"
  | "usuarios"
  | "cursos"
  | "semestres"
  | "asignaciones"
  | "plantillas"
  | "configuracion";

export function CatalogPage({ section }: { section: CatalogSection }) {
  const { t } = useI18n();
  const { data, error, loading, reload } = useRemoteData(apiFetchCatalogoAdmin);

  return (
    <div className="space-y-6 px-4 py-7 sm:px-7 lg:px-10 lg:py-9">
      <header>
        <h1 className="text-2xl font-semibold text-text-primary">
          {t(`modules.${section}`)}
        </h1>
        {section === "resumen" && (
          <p className="mt-2 text-sm text-text-secondary">
            {t("modules.adminHint")}
          </p>
        )}
      </header>
      {error && (
        <RequestError
          error={error}
          onRetry={reload}
          stale={!!data}
          pending={loading}
        />
      )}
      {loading && !data && (
        <p role="status" className="py-8 text-text-secondary">
          {t("common.loading")}
        </p>
      )}
      {data && (
        <>
          {section === "resumen" && (
            <>
              <SummaryStrip
                items={[
                  {
                    label: t("modules.usuarios"),
                    value: data.usuarios.length,
                    hint: t("modules.registered"),
                  },
                  {
                    label: t("modules.cursos"),
                    value: data.cursos.length,
                    hint: t("modules.registered"),
                  },
                  {
                    label: t("modules.semestres"),
                    value: data.semestres.length,
                    hint: t("modules.registered"),
                  },
                  {
                    label: t("modules.asignaciones"),
                    value: data.asignaciones.length,
                    hint: t("modules.foldersCreated"),
                  },
                ]}
              />
              <p className="text-sm text-text-secondary">
                {t("modules.configHint")}
              </p>
            </>
          )}
          {section === "usuarios" && (
            <Usuarios catalogo={data} onUpdated={reload} />
          )}
          {section === "cursos" && (
            <Cursos catalogo={data} onUpdated={reload} />
          )}
          {section === "semestres" && (
            <Semestres catalogo={data} onUpdated={reload} />
          )}
          {section === "asignaciones" && (
            <Asignaciones catalogo={data} onUpdated={reload} />
          )}
          {section === "plantillas" && (
            <Plantillas catalogo={data} onUpdated={reload} />
          )}
          {section === "configuracion" && <Configuracion catalogo={data} />}
        </>
      )}
    </div>
  );
}
