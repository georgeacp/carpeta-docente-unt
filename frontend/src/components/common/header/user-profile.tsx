"use client";

import { LogoutIcon, UserCircleIcon } from "@/components/common/header/icons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/tailgrids/core/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuHeader,
  DropdownMenuItem,
  DropdownMenuSection,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/tailgrids/core/dropdown";
import { useAuth } from "@/context/auth-context";
import {
  parseProfilePreferences,
  readProfilePreferencesRaw,
  subscribeProfilePreferences,
} from "@/lib/profile-preferences";
import { AltArrowDownIcon } from "@/utils/icon";
import Link from "@/components/common/guarded-link";
import { useMemo, useSyncExternalStore } from "react";

const HONORIFIC_PREFIX_RE = /^(dr|dra|mg|mag|msc|ing|lic|prof|sr|sra|srta)\.?$/i;

function getAvatarInitial(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const meaningful = parts.filter((part) => !HONORIFIC_PREFIX_RE.test(part) && !part.endsWith("."));
  const token = meaningful[0] ?? parts[0] ?? "";
  return token ? token.charAt(0).toLocaleUpperCase("es") : "U";
}

const etiquetasRol = {
  docente: "Docente",
  revisor: "Revisor",
  admin: "Administrador",
};

export function UserProfileButton() {
  const { usuario, logout } = useAuth();
  const displayName = usuario?.nombre || "Usuario Institucional";
  const displayEmail = usuario?.email || "";
  const avatarInitial = getAvatarInitial(displayName);
  const rawPrefs = useSyncExternalStore(
    subscribeProfilePreferences,
    () => readProfilePreferencesRaw(usuario?.id),
    () => null,
  );
  const avatarDataUrl = useMemo(
    () => parseProfilePreferences(rawPrefs).account.avatarDataUrl,
    [rawPrefs],
  );

  const displayRole = usuario?.rol ? etiquetasRol[usuario.rol] : "Invitado";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Mi cuenta"
        className="group flex h-11 min-w-0 max-w-full cursor-pointer items-center gap-2.5 rounded-lg border-0 px-1.5 text-left transition-colors duration-150 outline-none hover:bg-background-gray-primary focus-visible:ring-4 focus-visible:ring-input-primary-focus-border/20 focus-visible:ring-offset-1 data-focus-visible:ring-4 data-focus-visible:ring-input-primary-focus-border/20 data-focus-visible:ring-offset-1 sm:w-52 xl:h-10"
      >
        <Avatar aria-hidden="true" size="sm" className="size-9 shrink-0">
          {avatarDataUrl && <AvatarImage src={avatarDataUrl} alt="" />}
          <AvatarFallback className="rounded-full bg-button-primary-background text-sm font-semibold text-button-primary-text ring-1 ring-black/5 in-data-[theme=dark]:ring-white/15">
            {avatarInitial}
          </AvatarFallback>
        </Avatar>

        <span className="hidden min-w-0 flex-1 truncate text-sm leading-5 font-medium text-text-primary sm:block">
          {displayName}
        </span>

        <AltArrowDownIcon aria-hidden="true" className="size-4 shrink-0 text-icon-tertiary transition-transform duration-200 group-hover:text-text-secondary group-aria-expanded:-rotate-180 group-aria-expanded:text-text-primary motion-reduce:transition-none" />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        placement="bottom end"
        offset={16}
        className="w-72 min-w-0 max-w-[calc(100vw-2rem)] overflow-hidden border-card-border bg-card-background p-0 shadow-lg"
      >
        <DropdownMenuSection>
          <DropdownMenuHeader className="flex items-center gap-3 border-b border-card-border px-3.5 py-3">
            <Avatar aria-hidden="true" size="sm" className="size-9 shrink-0">
              {avatarDataUrl && <AvatarImage src={avatarDataUrl} alt="" />}
              <AvatarFallback className="rounded-full bg-button-primary-background text-sm font-semibold text-button-primary-text ring-1 ring-black/5 in-data-[theme=dark]:ring-white/15">
                {avatarInitial}
              </AvatarFallback>
            </Avatar>

            <div className="min-w-0 flex-1">
              <p
                title={displayName}
                className="truncate text-sm leading-5 font-semibold text-text-primary"
              >
                {displayName}
              </p>
              {displayEmail && (
                <p
                  title={displayEmail}
                  className="truncate text-xs leading-4 text-text-secondary"
                >
                  {displayEmail}
                </p>
              )}
              <p className="mt-0.5 truncate text-[11px] leading-4 font-medium text-brand-600">
                {displayRole}
              </p>
            </div>
          </DropdownMenuHeader>

          <DropdownMenuItem
            href="/profile"
            textValue="Mi perfil"
            className="m-1.5 w-auto cursor-pointer gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-text-secondary transition-colors duration-150 hover:bg-background-gray-secondary_alt hover:text-text-primary focus:bg-background-gray-secondary_alt focus:text-text-primary data-focused:bg-background-gray-secondary_alt data-focused:text-text-primary"
            render={(domProps) =>
              "href" in domProps ? (
                <Link {...domProps} />
              ) : (
                <div {...domProps} />
              )
            }
          >
            <span aria-hidden="true" className="shrink-0 text-icon-tertiary transition-colors group-hover:text-icon-primary group-focus:text-icon-primary group-data-focused:text-icon-primary">
              <UserCircleIcon />
            </span>
            <span className="leading-5">Mi perfil</span>
          </DropdownMenuItem>
        </DropdownMenuSection>

        <DropdownMenuSeparator className="bg-card-border" />

        <DropdownMenuItem
          textValue="Cerrar sesión"
          onAction={() => {
            logout();
          }}
          className="m-1.5 w-auto cursor-pointer gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-text-secondary transition-colors duration-150 hover:bg-badge-error-background hover:text-badge-error-text focus:bg-badge-error-background focus:text-badge-error-text data-focused:bg-badge-error-background data-focused:text-badge-error-text in-data-[theme=dark]:hover:text-badge-error-icon-color in-data-[theme=dark]:focus:text-badge-error-icon-color in-data-[theme=dark]:data-focused:text-badge-error-icon-color"
        >
          <span aria-hidden="true" className="shrink-0 text-icon-tertiary transition-colors group-hover:text-badge-error-text group-focus:text-badge-error-text group-data-focused:text-badge-error-text in-data-[theme=dark]:group-hover:text-badge-error-icon-color in-data-[theme=dark]:group-focus:text-badge-error-icon-color in-data-[theme=dark]:group-data-focused:text-badge-error-icon-color">
            <LogoutIcon />
          </span>
          <span className="leading-5">Cerrar sesión</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
