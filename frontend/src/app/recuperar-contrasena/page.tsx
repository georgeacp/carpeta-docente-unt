"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { PublicAuthPage } from "@/components/common/public-auth-page";
import { Alert, AlertContent, AlertDescription, AlertIndicator, AlertTitle } from "@/components/tailgrids/core/alert";
import { Button } from "@/components/tailgrids/core/button";
import { InputGroup, InputGroupInput } from "@/components/tailgrids/core/input-group";
import { Label } from "@/components/tailgrids/core/label";

export default function RecuperarContrasenaPage() {
  const [correo, setCorreo] = useState("");
  const [estado, setEstado] = useState<"formulario" | "correo-invalido" | "solicitud-completa">("formulario");

  const solicitarEnlace = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setEstado(correo.trim().toLowerCase().endsWith("@unitru.edu.pe") ? "solicitud-completa" : "correo-invalido");
  };

  return (
    <PublicAuthPage>
      <section aria-labelledby="recuperar-contrasena" className="w-full max-w-lg rounded-2xl border border-card-border bg-card-surface-area px-6 py-8 sm:p-9">
        <header className="mb-7 text-center">
          <h1 id="recuperar-contrasena" className="text-2xl font-semibold tracking-tight text-text-primary">
            Recuperar contraseña
          </h1>
          <p className="mt-2 text-sm leading-6 text-text-secondary">
            Ingrese su correo institucional para solicitar un enlace de recuperación.
          </p>
        </header>
        <form onSubmit={solicitarEnlace} className="space-y-5">
          <div>
            <Label htmlFor="correo-recuperacion" className="mb-2 block text-sm font-medium text-text-primary">
              Correo institucional
            </Label>
            <InputGroup className="w-full">
              <InputGroupInput
                id="correo-recuperacion"
                type="email"
                autoComplete="email"
                placeholder="usuario@unitru.edu.pe"
                required
                value={correo}
                onChange={(event) => {
                  setCorreo(event.target.value);
                  setEstado("formulario");
                }}
                aria-invalid={estado === "correo-invalido" || undefined}
                aria-describedby={estado === "correo-invalido" ? "error-correo-recuperacion" : undefined}
                className="min-h-12 text-base text-text-primary placeholder:text-text-secondary sm:text-sm"
              />
            </InputGroup>
            {estado === "correo-invalido" && (
              <p id="error-correo-recuperacion" role="alert" className="mt-2 text-sm text-badge-error-text">
                Ingrese un correo del dominio institucional @unitru.edu.pe.
              </p>
            )}
          </div>
          <Button type="submit" variant="primary" size="md" className="min-h-12 w-full font-medium shadow-none">
            Enviar enlace de recuperación
          </Button>
        </form>
        {estado === "solicitud-completa" && (
          <Alert status="success" role="status" className="mt-5">
            <AlertIndicator />
            <AlertContent className="gap-1">
              <AlertTitle>Revise su bandeja de entrada</AlertTitle>
              <AlertDescription>
                Si su correo está asociado a una cuenta, recibirá un enlace para restablecer su contraseña.
              </AlertDescription>
            </AlertContent>
          </Alert>
        )}
        <div className="mt-4 text-center text-sm">
          <Link href="/login" className="inline-flex min-h-11 items-center rounded-sm font-medium text-badge-primary-text hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500">
            Volver a iniciar sesión
          </Link>
        </div>
      </section>
    </PublicAuthPage>
  );
}
