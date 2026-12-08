"use client";

import { titulosCatalogo } from "@/lib/academic-labels";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { RequestError } from "@/components/common/request-error";
import { Card } from "@/components/tailgrids/core/card";
import { useInstitutionalInvalidation, useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { apiFetchCatalogoAdmin } from "@/lib/api";
import { catalogCreateForms, titulosCreacion, type CatalogCreationSection } from "./catalog-create-action";

export function CatalogCreatePage({ section }: { section: CatalogCreationSection }) {
  const router = useRouter();
  const { data, error, loading, reload } = useInstitutionalQuery(["admin-catalog"], apiFetchCatalogoAdmin, 60_000);
  const invalidate = useInstitutionalInvalidation();
  const active = useRef(false);
  const listHref = "/admin/" + section;
  const Form = catalogCreateForms[section];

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
    <div className="mt-6 space-y-5 px-4 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="text-2xl leading-8 font-medium tracking-[-0.2px] text-text-primary sm:text-[28px]">
          {titulosCreacion[section]}
        </h1>
        <Breadcrumbs
          items={[
            { label: "Gestión académica" },
            { label: titulosCatalogo[section], href: listHref },
            { label: titulosCreacion[section] },
          ]}
        />
      </header>
      <div className="max-w-2xl space-y-4">
        {error && <RequestError error={error} onRetry={reload} stale={!!data} pending={loading} />}
        {loading && !data && (
          <ContentSkeleton layout="form" />
        )}
        {data && (
          <Card>
            <Form catalogo={data} onCreated={() => {
              invalidate("admin-catalog", "admin-config", "report-options", "report-preview");
              returnToList();
            }} onCancel={returnToList} />
          </Card>
        )}
      </div>
    </div>
  );
}
