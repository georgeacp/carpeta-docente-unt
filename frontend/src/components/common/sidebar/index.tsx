"use client";

import { Brand } from "@/components/common/brand";
import { CollapsibleGroup } from "@/components/tailgrids/core/collapsible";
import { useAuth } from "@/context/auth-context";
import { cn } from "@/utils/cn";
import Link from "@/components/common/guarded-link";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import type { Key } from "react-aria-components";
import { getNavDataByRole } from "./data";
import { CloseIcon, SidebarExpandedIcon, ThreeDots } from "./icon";
import NavItem from "./nav-item";
import { findActiveGroupKey } from "./utils";

export default function Sidebar({
  isSidebarOpen,
  toggleSidebar,
  isMobileSheet = false,
  onItemClick,
}: {
  isSidebarOpen: boolean;
  toggleSidebar: () => void;
  isMobileSheet?: boolean;
  onItemClick?: () => void;
}) {
  const pathname = usePathname();
  const { usuario } = useAuth();
  // El menú depende del rol activo.
  const navData = useMemo(
    () => getNavDataByRole(usuario?.rol),
    [usuario?.rol],
  );

  // Compute which group should be open based on the current route
  const activeGroupKey = useMemo(
    () => findActiveGroupKey(pathname, navData),
    [pathname, navData],
  );

  const [expandedKeys, setExpandedKeys] = useState<Set<Key>>(
    () => new Set<Key>(activeGroupKey ? [activeGroupKey] : []),
  );

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div
        className={cn(
          "flex items-center px-4 pt-7 text-text-primary",
          isSidebarOpen ? "justify-between" : "flex-col justify-center gap-4",
        )}
      >
        <Link href="/" className="rounded-sm">
          <Brand compact={!isSidebarOpen} />
        </Link>

        <button
          onClick={() => toggleSidebar()}
          className={cn(
            "flex min-h-10 min-w-8 items-center justify-center rounded-lg transition-colors cursor-pointer",
            isMobileSheet
              ? "rounded-lg text-icon-tertiary hover:bg-background-gray-primary hover:text-text-primary"
              : "text-icon-tertiary hover:text-text-secondary",
          )}
          aria-label={isMobileSheet ? "Cerrar menú" : "Contraer o expandir menú"}
          aria-expanded={isSidebarOpen}
        >
          {isMobileSheet ? <CloseIcon /> : <SidebarExpandedIcon />}
        </button>
      </div>

      {/* Navigation */}
      <nav
        aria-label="Navegación principal"
        className={cn(
          "scrollbar-thin flex-1 overflow-y-auto pb-4",
          isSidebarOpen ? "mt-6 px-4 pt-5" : "mt-5 px-2",
        )}
      >
        <CollapsibleGroup
          expandedKeys={expandedKeys}
          onExpandedChange={setExpandedKeys}
          className={cn(isSidebarOpen && "space-y-6")}
        >
          {navData.map((section) => (
            <div key={section.label}>
              {/* Expanded: show section label | Collapsed: show divider between sections */}
              {isSidebarOpen ? (
                <p className="mb-4 text-xs leading-4 font-medium tracking-wider text-text-tertiary uppercase">
                  {section.label}
                </p>
              ) : (
                section.label && (
                  <span className="flex items-center justify-center pt-5 pb-3 text-icon-secondary">
                    <ThreeDots />
                  </span>
                )
              )}

              <div className={cn("space-y-1", !isSidebarOpen && "space-y-1.5")}>
                {section.items.map((item) => (
                  <NavItem
                    key={item.title}
                    id={item.title}
                    icon={item.icon}
                    label={item.title}
                    href={item.url}
                    items={item.items}
                    collapsed={!isSidebarOpen}
                    onItemClick={onItemClick}
                  />
                ))}
              </div>
            </div>
          ))}
        </CollapsibleGroup>
      </nav>
    </div>
  );
}
