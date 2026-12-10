"use client";

import { useState } from "react";
import Image from "next/image";
import { Button } from "@/components/tailgrids/core/button";

export function LoginGoogleOption({ disabled, onPress }: { disabled: boolean; onPress: () => void }) {
  const [mostrarAyuda, setMostrarAyuda] = useState(false);

  return (
    <div>
      <Button
        type="button"
        appearance="outline"
        isDisabled={disabled}
        onPress={() => {
          setMostrarAyuda(true);
          onPress();
        }}
        className="min-h-12 w-full gap-2.5 border-input-border bg-input-background text-text-primary shadow-none hover:border-brand-500/40 hover:bg-background-gray-secondary hover:text-text-primary"
      >
        <span className="relative size-5 shrink-0 overflow-hidden rounded-full">
          <Image
            src="/images/social-icons/google.svg"
            alt=""
            width={36}
            height={36}
            className="absolute top-1/2 left-1/2 size-9 max-w-none -translate-1/2"
          />
        </span>
        Continuar con Google
      </Button>
      {mostrarAyuda && (
        <p role="status" className="mt-2 text-center text-xs leading-5 text-text-secondary">
          Continúe con el correo de su cuenta institucional.
        </p>
      )}
      <div className="my-5 flex items-center gap-3 text-xs text-text-secondary">
        <span className="h-px flex-1 bg-card-border" aria-hidden="true" />
        o
        <span className="h-px flex-1 bg-card-border" aria-hidden="true" />
      </div>
    </div>
  );
}
