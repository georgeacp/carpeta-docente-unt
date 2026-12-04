"use client";

import { LoginIntro } from "@/components/common/login-intro";
import LanguageSwitcher from "@/components/common/header/language-switcher";
import ThemeToggle from "@/components/common/header/theme-toggle";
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
import { useI18n } from "@/context/i18n-context";
import { ChevronDown, Envelope1, Eye, EyeDisabled, Locked3 } from "@tailgrids/icons";
import React, { useState } from "react";
import { toast } from "sonner";

export default function LoginPage() {
  const { cargando, loginWithCredentials } = useAuth();
  const { t } = useI18n();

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
      setError({ field: "email", message: t("login.errorEmptyEmail") });

      return;
    }

    if (!cleanEmail.toLowerCase().endsWith("@unitru.edu.pe")) {
      setError({ field: "email", message: t("login.errorDomain") });

      return;
    }

    if (!password.trim()) {
      setError({ field: "password", message: t("login.errorEmptyPassword") });

      return;
    }

    setLoading(true);

    try {
      await loginWithCredentials(cleanEmail, password);
      toast.success(t("login.success"));
    } catch (err) {
      const msg = err instanceof Error ? err.message : t("login.failed");
      setError({ message: msg });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background-gray-secondary_alt_2 text-text-primary">
      <div className="flex items-center justify-end gap-2 px-4 py-3 sm:px-8">
        <LanguageSwitcher />
        <ThemeToggle />
      </div>
      <div className="flex flex-1 items-center justify-center px-4 pb-6 sm:px-8">
        <div className="grid w-full max-w-5xl overflow-hidden rounded-2xl border border-card-border bg-card-surface-area lg:min-h-152 lg:grid-cols-[1fr_1.1fr]">
          <LoginIntro />
          <div className="flex flex-col justify-center px-6 py-8 sm:px-10 lg:px-14 lg:py-10">
            <div className="mb-7">
              <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
                {t("login.welcomeBack")}
              </h1>
              <p className="mt-2 text-sm leading-6 text-text-secondary">
                {t("login.welcomeSub")}
              </p>
            </div>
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
                <div>
                  <Label
                    htmlFor="email"
                    className="mb-2 block text-sm font-medium text-text-primary"
                  >
                    {t("login.emailLabel")}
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
                      placeholder={t("login.emailPlaceholder")}
                      className="min-h-12 text-base text-text-primary placeholder:text-text-secondary sm:text-sm"
                    />
                  </InputGroup>
                </div>
                <div>
                  <Label
                    htmlFor="password"
                    className="mb-2 block text-sm font-medium text-text-primary"
                  >
                    {t("login.passwordLabel")}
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
                          ? t("login.hidePassword")
                          : t("login.showPassword")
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
                      <span>{t("login.verifying")}</span>
                    </span>
                  ) : (
                    t("login.submit")
                  )}
                </Button>
              </fieldset>
            </form>
            <details className="group mt-4 text-sm text-text-secondary">
              <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-sm hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500">
                {t("login.forgotPassword")}
                <ChevronDown aria-hidden="true" className="size-4 group-open:rotate-180" />
              </summary>
              <p className="max-w-prose leading-6">{t("login.forgotPasswordHint")}</p>
            </details>
          </div>
        </div>
      </div>
      <p className="px-4 pb-5 text-center text-xs leading-5 text-text-tertiary">
        {t("login.copyright")}
      </p>
    </div>
  );
}
