"use client";

import Link from "next/link";
import { Brand } from "@/components/common/brand";
import { buttonStyles } from "@/components/tailgrids/core/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-card-surface-area px-4 py-10 text-text-primary">
      <div className="w-full max-w-lg space-y-6">
        <Brand />
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold">Página no encontrada</h1>
          <p className="text-sm leading-6 text-text-secondary">Revise la dirección o vuelva al inicio.</p>
        </div>
        <Link href="/" className={buttonStyles({ size: "xl", className: "w-fit" })}>
          Volver al inicio
        </Link>
      </div>
    </main>
  );
}
