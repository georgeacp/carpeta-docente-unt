"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { RequestError } from "@/components/common/request-error";
import { Card } from "@/components/tailgrids/core/card";
import { useI18n } from "@/context/i18n-context";
import { useInstitutionalInvalidation, useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import { apiFetchCatalogoAdmin } from "@/lib/api";
import { catalogCreateForms, type CatalogCreationSection } from "./catalog-create-action";

export function CatalogCreatePage({ section }: { section: CatalogCreationSection }) {
  const { t } = useI18n();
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
