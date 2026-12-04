"use client";

import Link from "next/link";
import { Brand } from "@/components/common/brand";
import { buttonStyles } from "@/components/tailgrids/core/button";
import { useI18n } from "@/context/i18n-context";

export default function NotFound() {
  const { t } = useI18n();

  return (
    <main className="flex min-h-dvh items-center justify-center bg-card-surface-area px-4 py-10 text-text-primary">
      <div className="w-full max-w-lg space-y-6">
        <Brand />
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold">{t("common.pageNotFound")}</h1>
          <p className="text-sm leading-6 text-text-secondary">{t("common.pageNotFoundHint")}</p>
        </div>
        <Link href="/" className={buttonStyles({ size: "xl", className: "w-fit" })}>
          {t("common.backToHome")}
        </Link>
      </div>
    </main>
  );
}
