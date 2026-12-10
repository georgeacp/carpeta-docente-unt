"use client";

import { Breadcrumbs } from "@/components/common/breadcrumbs";
import Link from "@/components/common/guarded-link";
import { usePathname } from "next/navigation";
import { ReactNode } from "react";
import { tabsItems } from "./data";

export default function ProfileLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="mt-6 space-y-5 px-4 lg:px-6">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="text-2xl leading-8 font-medium tracking-[-0.2px] text-text-primary sm:text-[28px]">
          Perfil
        </h1>
        <Breadcrumbs items={[{ label: "Inicio", href: "/" }, { label: "Perfil" }]} />
      </header>

      <div className="flex max-w-full flex-col gap-x-0 gap-y-0 rounded-xl border-[0.5px] border-card-border bg-card-background p-0 md:flex-row lg:min-h-150">
        <nav
          aria-label="Secciones del perfil"
          className="flex w-full shrink-0 flex-col gap-2 self-stretch border-b border-card-border px-3 py-5 md:w-64 md:border-r md:border-b-0 lg:w-84.5 lg:py-6"
        >
          {tabsItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                data-active={isActive}
                className="flex w-full items-start justify-start gap-3 rounded-xl p-2.5 transition-colors hover:bg-background-gray-secondary_alt/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 data-[active=true]:bg-background-gray-secondary_alt"
              >
                <span
                  aria-hidden="true"
                  className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-border-secondary-alt bg-background-gray-secondary_alt text-icon-secondary"
                >
                  {item.icon}
                </span>
                <span className="flex min-w-0 flex-col items-start gap-1">
                  <span className="text-sm font-semibold text-text-primary">{item.title}</span>
                  <span className="text-xs font-normal text-text-tertiary">
                    {item.description}
                  </span>
                </span>
              </Link>
            );
          })}
        </nav>

        <div className="min-w-0 w-full flex-1 p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}
