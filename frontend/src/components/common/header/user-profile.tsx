"use client";

import { LogoutIcon, UserCircleIcon } from "@/components/common/header/icons";
import { Avatar, AvatarFallback } from "@/components/tailgrids/core/avatar";
import { Badge } from "@/components/tailgrids/core/badge";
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
import { useI18n } from "@/context/i18n-context";
import { AltArrowDownIcon } from "@/utils/icon";
import Link from "@/components/common/guarded-link";

const HONORIFIC_PREFIX_RE = /^(dr|dra|mg|mag|msc|ing|lic|prof|sr|sra|srta)\.?$/i;

function getAvatarInitial(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const meaningful = parts.filter((part) => !HONORIFIC_PREFIX_RE.test(part) && !part.endsWith("."));
  const token = meaningful[0] ?? parts[0] ?? "";
  return token ? token.charAt(0).toLocaleUpperCase("es") : "U";
}

export function UserProfileButton() {
  const { usuario, logout } = useAuth();
  const { t } = useI18n();

  const displayName = usuario?.nombre || t("common.institutionalUser");
  const displayEmail = usuario?.email || "";
  const avatarInitial = getAvatarInitial(displayName);

  const displayRole = usuario?.rol ? t("roles." + usuario.rol) : t("common.guest");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("common.accountMenu")}
        className="group flex min-h-11 max-w-full cursor-pointer items-center gap-2.5 rounded-lg border-0 px-2 py-1.5 text-left transition-colors duration-150 outline-none hover:bg-background-gray-secondary_alt data-hovered:bg-background-gray-secondary_alt aria-expanded:bg-background-gray-secondary_alt focus-visible:ring-4 focus-visible:ring-input-primary-focus-border/20 focus-visible:ring-offset-1 data-focus-visible:ring-4 data-focus-visible:ring-input-primary-focus-border/20 data-focus-visible:ring-offset-1"
      >
        <Avatar size="sm" className="size-9">
          <AvatarFallback className="rounded-full bg-button-primary-background text-sm font-semibold text-button-primary-text ring-1 ring-black/5 in-data-[theme=dark]:ring-white/15">
            {avatarInitial}
          </AvatarFallback>
        </Avatar>

        <span className="hidden min-w-0 flex-col sm:flex">
          <span className="max-w-[160px] truncate text-sm leading-tight font-semibold text-text-primary">
            {displayName}
          </span>
          <span className="max-w-[160px] truncate text-xs leading-tight font-normal text-text-secondary">
            {displayRole}
          </span>
        </span>

        <AltArrowDownIcon className="size-4 shrink-0 text-icon-tertiary transition-transform duration-200 group-hover:text-text-secondary group-aria-expanded:-rotate-180 group-aria-expanded:text-text-primary" />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        placement="bottom end"
        className="w-72 max-w-[calc(100vw-2rem)] overflow-hidden border-card-border bg-card-background p-0 shadow-xl"
      >
        <DropdownMenuSection>
          <DropdownMenuHeader className="space-y-1 border-b border-card-border px-4 py-3">
            <p className="break-words text-sm font-semibold text-text-primary">{displayName}</p>
            {displayEmail && <p className="break-all text-xs text-text-secondary">{displayEmail}</p>}
            <Badge size="sm" color="primary" className="mt-1.5">
              {displayRole}
            </Badge>
          </DropdownMenuHeader>

          <DropdownMenuItem
            href="/profile"
            textValue={t("nav.myProfile")}
            className="m-1.5 min-h-11 w-auto cursor-pointer px-3 text-text-primary transition-colors duration-150 focus:text-text-primary data-focused:text-text-primary"
            render={(domProps) =>
              "href" in domProps ? (
                <Link {...domProps} />
              ) : (
                <div {...domProps} />
              )
            }
          >
            <span className="shrink-0 text-icon-secondary transition-colors group-hover:text-text-primary group-focus:text-text-primary group-data-focused:text-text-primary">
              <UserCircleIcon />
            </span>
            <span className="leading-5 font-medium">{t("nav.myProfile")}</span>
          </DropdownMenuItem>
        </DropdownMenuSection>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          textValue={t("common.logout")}
          onAction={() => {
            logout();
          }}
          className="m-1.5 min-h-11 w-auto cursor-pointer px-3 text-text-primary transition-colors duration-150 hover:bg-badge-error-background hover:text-badge-error-text focus:bg-badge-error-background focus:text-badge-error-text data-focused:bg-badge-error-background data-focused:text-badge-error-text in-data-[theme=dark]:hover:text-badge-error-icon-color in-data-[theme=dark]:focus:text-badge-error-icon-color in-data-[theme=dark]:data-focused:text-badge-error-icon-color"
        >
          <span className="shrink-0 text-icon-secondary transition-colors group-hover:text-badge-error-text group-focus:text-badge-error-text group-data-focused:text-badge-error-text in-data-[theme=dark]:group-hover:text-badge-error-icon-color in-data-[theme=dark]:group-focus:text-badge-error-icon-color in-data-[theme=dark]:group-data-focused:text-badge-error-icon-color">
            <LogoutIcon />
          </span>
          <span className="leading-5 font-medium">{t("common.logout")}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
