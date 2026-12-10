"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import ThemeToggle from "@/components/common/header/theme-toggle";
import { RequestError } from "@/components/common/request-error";
import { Spinner } from "@/components/tailgrids/core/spinner";
import { useAuth } from "@/context/auth-context";
import { useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { rutaInicio } from "@/lib/ruta-inicio";
import { cn } from "@/utils/cn";

export function PublicAuthPage({
  children,
  mostrarEncabezadoYPie = true,
}: {
  children: ReactNode;
  mostrarEncabezadoYPie?: boolean;
}) {
  const { usuario, cargando, verificarSesionGuardada } = useAuth();
  const { data: sesion, error, loading, reload } = useInstitutionalQuery(
    ["verificar-sesion-publica"], verificarSesionGuardada, 0,
  );
  const router = useRouter();

  useEffect(() => {
    if (usuario && sesion && !loading && !error) router.replace(rutaInicio(sesion.rol));
  }, [router, sesion, usuario, loading, error]);

  return (
    <div className="flex min-h-dvh flex-col bg-background-gray-secondary_alt_2 text-text-primary">
      {mostrarEncabezadoYPie && (
        <div className="flex items-center justify-end gap-2 px-4 py-3 sm:px-8">
          <ThemeToggle />
        </div>
      )}
      <main className={cn(
        "flex flex-1 items-center justify-center px-4 sm:px-8",
        mostrarEncabezadoYPie ? "pb-6" : "py-4 sm:py-6",
      )}>
        {!cargando && !usuario ? children : error && !loading ? (
          <div className="w-full max-w-md">
            <RequestError error={error} onRetry={reload} />
          </div>
        ) : (
          <div role="status" className="flex items-center gap-3 text-sm text-text-secondary">
            <Spinner size="md" />
            Verificando sesión institucional...
          </div>
        )}
      </main>
      {mostrarEncabezadoYPie && (
        <p className="px-4 pb-5 text-center text-xs leading-5 text-text-tertiary">
          Universidad Nacional de Trujillo · Carpeta Docente
        </p>
      )}
    </div>
  );
}
