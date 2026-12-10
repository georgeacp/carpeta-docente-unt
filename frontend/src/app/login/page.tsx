"use client";

import { LoginGoogleOption } from "@/components/common/login-google-option";
import { LoginIntro } from "@/components/common/login-intro";
import { PublicAuthPage } from "@/components/common/public-auth-page";
import {
  Alert,
  AlertContent,
  AlertDescription,
  AlertIndicator,
} from "@/components/tailgrids/core/alert";
import { Button } from "@/components/tailgrids/core/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/tailgrids/core/input-group";
import { Label } from "@/components/tailgrids/core/label";
import { Spinner } from "@/components/tailgrids/core/spinner";
import { useAuth } from "@/context/auth-context";
import { ArrowRight, Envelope1, Eye, EyeDisabled, Locked3 } from "@tailgrids/icons";
import Link from "next/link";
import React, { useRef, useState } from "react";
import { toast } from "sonner";

export default function LoginPage() {
  const { cargando, loginWithCredentials } = useAuth();
  const emailField = useRef<HTMLDivElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{
    message: string;
    field?: "email" | "password";
  } | null>(null);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cargando || loading) return;
    setError(null);

    const cleanEmail = email.trim();

    if (!cleanEmail) {
      setError({ field: "email", message: "Por favor ingrese su correo institucional." });

      return;
    }

    if (!cleanEmail.toLowerCase().endsWith("@unitru.edu.pe")) {
      setError({ field: "email", message: "El correo debe pertenecer al dominio institucional @unitru.edu.pe" });

      return;
    }

    if (!password.trim()) {
      setError({ field: "password", message: "Por favor ingrese su contraseña." });

      return;
    }

    setLoading(true);

    try {
      await loginWithCredentials(cleanEmail, password);
      toast.success("Autenticación exitosa. Cargando panel institucional...");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Credenciales inválidas o cuenta inactiva.";
      setError({ message: msg });
    } finally {
      setLoading(false);
    }
  };

  return (
    <PublicAuthPage mostrarEncabezadoYPie={false}>
      <div className="grid w-full max-w-lg overflow-hidden rounded-2xl border border-card-border bg-card-surface-area motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-500 lg:min-h-152 lg:max-w-5xl lg:grid-cols-2">
        <LoginIntro />
        <div className="flex min-w-0 flex-col justify-center px-6 py-6 sm:px-9 sm:py-7 lg:px-12 lg:py-10">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold tracking-tight text-text-primary lg:text-3xl">
              Acceder a su carpeta
            </h1>
            <p className="mt-2 text-sm leading-6 text-text-secondary">
              Inicie sesión en el sistema académico de la UNT.
            </p>
          </div>
          <LoginGoogleOption disabled={cargando || loading} onPress={() => emailField.current?.querySelector("input")?.focus()} />
          {error && (
            <Alert id="login-error" status="error" className="mb-5 w-full">
              <AlertIndicator />
              <AlertContent>
                <AlertDescription>{error.message}</AlertDescription>
              </AlertContent>
            </Alert>
          )}
          <form
            onSubmit={handleFormSubmit}
            aria-busy={cargando || loading}
          >
            <fieldset disabled={cargando || loading} className="min-w-0 space-y-5">
              <div ref={emailField}>
                <Label
                  htmlFor="email"
                  className="mb-2 block text-sm font-medium text-text-primary"
                >
                  Correo institucional
                </Label>
                <InputGroup className="w-full">
                  <InputGroupAddon
                    align="inline-start"
                    className="text-icon-tertiary"
                  >
                    <Envelope1 className="size-4" />
                  </InputGroupAddon>
                  <InputGroupInput
                    id="email"
                    aria-invalid={error?.field === "email" || undefined}
                    aria-describedby={error?.field === "email" ? "login-error" : undefined}
                    type="email"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setError(null);
                    }}
                    placeholder="usuario@unitru.edu.pe"
                    className="min-h-12 text-base text-text-primary placeholder:text-text-secondary sm:text-sm"
                  />
                </InputGroup>
              </div>
              <div>
                <Label
                  htmlFor="password"
                  className="mb-2 block text-sm font-medium text-text-primary"
                >
                  Contraseña
                </Label>
                <InputGroup className="w-full">
                  <InputGroupAddon
                    align="inline-start"
                    className="text-icon-tertiary"
                  >
                    <Locked3 className="size-4" />
                  </InputGroupAddon>
                  <InputGroupInput
                    id="password"
                    aria-invalid={error?.field === "password" || undefined}
                    aria-describedby={error?.field === "password" ? "login-error" : undefined}
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError(null);
                    }}
                    className="min-h-12 text-base text-text-primary sm:text-sm"
                  />
                  <InputGroupButton
                    type="button"
                    size="icon-sm"
                    className="mr-1 min-h-11 min-w-11 text-icon-tertiary hover:text-text-primary"
                    onPress={() => setShowPassword(!showPassword)}
                    aria-label={
                      showPassword
                        ? "Ocultar contraseña"
                        : "Ver contraseña"
                    }
                  >
                    {showPassword ? (
                      <EyeDisabled aria-hidden="true" className="size-4" />
                    ) : (
                      <Eye aria-hidden="true" className="size-4" />
                    )}
                  </InputGroupButton>
                </InputGroup>
              </div>
              <Button
                type="submit"
                variant="primary"
                size="md"
                isDisabled={loading}
                className="min-h-12 w-full font-medium shadow-none transition-colors duration-150 motion-safe:active:scale-[0.99]"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <Spinner size="sm" />
                    <span>Verificando credenciales...</span>
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    Iniciar sesión <ArrowRight size={16} aria-hidden="true" focusable="false" />
                  </span>
                )}
              </Button>
            </fieldset>
          </form>
          <Link
            href="/recuperar-contrasena"
            className="mt-3 inline-flex min-h-11 w-fit items-center self-center rounded-sm text-sm font-medium text-badge-primary-text hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
          >
            ¿Olvidó su contraseña?
          </Link>
        </div>
      </div>
    </PublicAuthPage>
  );
}
