"use client";

import { Breadcrumbs } from "@/components/common/breadcrumbs";
import Link from "@/components/common/guarded-link";
import { usePathname } from "next/navigation";
import { ReactNode } from "react";

export default function ProfileLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const tabs = [
    { href: "/profile/account", label: "Datos institucionales" },
    { href: "/profile/security", label: "Seguridad y contraseña" },
  ];

  return (
    <div className="mt-6 space-y-5 px-4 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="text-2xl leading-8 font-medium tracking-[-0.2px] text-text-primary sm:text-[28px]">
          Perfil institucional
        </h1>
        <Breadcrumbs items={[{ label: "Cuenta" }, { label: "Mi perfil" }]} />
      </header>
      <nav aria-label="Secciones del perfil" className="flex flex-wrap gap-2">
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
