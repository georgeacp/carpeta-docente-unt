"use client";

import { Brand } from "@/components/common/brand";
import { LoginConnections } from "@/components/common/login-connections";

export function LoginIntro() {
  return (
    <div className="relative isolate flex flex-col overflow-hidden border-b border-card-border bg-background-gray-primary bg-linear-to-br from-brand-500/10 to-brand-500/3 px-6 py-4 sm:px-8 lg:justify-between lg:border-r lg:border-b-0 lg:p-10">
      <div className="relative z-10">
        <Brand />
      </div>
      <div className="pointer-events-none absolute -top-7 -right-3 -z-10 h-36 w-42 opacity-70 lg:relative lg:inset-auto lg:h-80 lg:w-full lg:opacity-100">
        <LoginConnections />
      </div>
      <div className="hidden lg:block">
        <h2 className="max-w-sm text-3xl leading-tight font-semibold tracking-tight text-text-primary">
          Documentación y entregas docentes
        </h2>
        <p className="mt-3 max-w-sm text-sm leading-6 text-text-secondary">
          Organice los documentos de sus cursos y consulte el estado de cada entrega.
        </p>
      </div>
    </div>
  );
}
