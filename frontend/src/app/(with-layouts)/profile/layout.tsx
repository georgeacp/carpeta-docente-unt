"use client";

import Link from "@/components/common/guarded-link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/context/i18n-context";
import { ReactNode } from "react";

export default function ProfileLayout({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const tabs = [
    { href: "/profile/account", label: t("profile.accountTab") },
    { href: "/profile/security", label: t("profile.securityTab") },
  ];

  return (
    <div className="space-y-6 px-4 py-7 sm:px-7 lg:px-10">
      <h1 className="text-2xl font-semibold text-text-primary">
        {t("profile.institutionalTitle")}
      </h1>
      <nav aria-label={t("profile.navigation")} className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${
                active
                  ? "bg-brand-100 text-brand-600"
                  : "text-text-secondary hover:bg-background-gray-primary"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
      {children}
    </div>
  );
}
