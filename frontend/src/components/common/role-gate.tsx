"use client";

import { ReactNode } from "react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { Usuario } from "@/lib/api";

export function RoleGate({
  roles,
  children,
}: {
  roles: Usuario["rol"][];
  children: ReactNode;
}) {
  const { usuario, cargando } = useAuth();
  if (cargando || !usuario)
    return (
      <p role="status" className="p-6 text-text-secondary">
        Cargando...
      </p>
    );

  if (!roles.includes(usuario.rol))
    return (
      <div className="space-y-4 p-6 text-text-primary">
        <h1 className="text-2xl font-semibold">No tienes acceso a este módulo</h1>
        <Link className="text-brand-600 underline" href={`/${usuario.rol}`}>
          Volver a mi espacio
        </Link>
      </div>
    );

  return children;
}
