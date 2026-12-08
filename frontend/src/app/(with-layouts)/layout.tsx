"use client";

import Header from "@/components/common/header";
import { dialogBackdropClass } from "@/components/common/dialog";
import Sidebar from "@/components/common/sidebar";
import {
  SheetContent,
  SheetOverlay,
  SheetTitle,
} from "@/components/tailgrids/core/sheet";
import { Spinner } from "@/components/tailgrids/core/spinner";
import { useAuth } from "@/context/auth-context";
import { cn } from "@/utils/cn";
import { useRouter } from "next/navigation";
import { Fragment, ReactNode, useEffect, useState } from "react";

export default function WithLayout({ children }: { children: ReactNode }) {
  const { usuario, cargando } = useAuth();
  const router = useRouter();

  // XL+ sidebar expand/collapse state
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  // Mobile sheet open state (< xl breakpoint)
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);

  useEffect(() => {
    if (!cargando && !usuario) {
      router.replace("/login");
    }
  }, [cargando, usuario, router]);

  if (cargando) {
    return (
      <div className="flex h-[100dvh] w-full items-center justify-center bg-background-gray-secondary_alt_2">
        <div className="flex flex-col items-center gap-3">
          <Spinner size="lg" />
          <p className="text-xs font-medium text-text-tertiary">
            Verificando sesión institucional...
          </p>
        </div>
      </div>
    );
  }

  if (!usuario) {
    return null;
  }

  const toggleSidebar = () => setIsSidebarOpen((prev) => !prev);

  return (
    <div className="flex h-dvh">
      {/*  Desktop sidebar (xl+) — always in DOM, toggles width  */}
      <aside
        className={cn(
          "hidden shrink-0 overflow-hidden xl:block",
          isSidebarOpen ? "w-67.5" : "w-18",
        )}
      >
        <Sidebar isSidebarOpen={isSidebarOpen} toggleSidebar={toggleSidebar} />
      </aside>

      {/*  Mobile sidebar (< xl) — Sheet sliding from the left  */}

      <SheetOverlay
        className={dialogBackdropClass}
        isOpen={isMobileSheetOpen}
        onOpenChange={setIsMobileSheetOpen}
      >
        <SheetContent
          side="left"
          showCloseButton={false}
          className="w-67.5! max-w-full! border-r border-card-border bg-card-surface-area p-0"
        >
          <SheetTitle className="sr-only">Abrir menú</SheetTitle>
          <Sidebar
            isSidebarOpen={true}
            toggleSidebar={() => {
              setIsMobileSheetOpen(false);
            }}
            onItemClick={() => {
              setIsMobileSheetOpen(false);
            }}
            isMobileSheet
          />
        </SheetContent>
      </SheetOverlay>

      {/*  Main content column  */}
      <div className="min-w-0 flex-1 lg:p-4">
        <div className="relative flex h-full flex-col overflow-hidden bg-card-surface-area lg:rounded-2xl lg:border-[0.5px] lg:border-card-surface-border lg:shadow-[0_3px_6px_-2px_rgba(0,0,0,0.02),0_1px_1px_0_rgba(0,0,0,0.04)]">
          <Header
            menuOpen={isMobileSheetOpen}
            onMenuClick={() => setIsMobileSheetOpen(true)}
          />

          <main
            id="main-content"
            tabIndex={-1}
            className="scrollbar-thin min-h-0 flex-1 overflow-y-auto"
          >
            <div className="mx-auto w-full max-w-384 pb-5">
              <Fragment key={JSON.stringify([usuario.id, usuario.rol, usuario.escuela])}>
                {children}
              </Fragment>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
