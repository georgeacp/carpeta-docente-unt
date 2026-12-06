"use client";

import type { ReactNode } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/tailgrids/core/tooltip";
import { cn } from "@/utils/cn";

export function TableActionGroup({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("inline-flex items-center justify-end gap-1", className)}>
      {children}
    </div>
  );
}

const toneClasses = {
  default: "text-icon-tertiary hover:bg-brand-100 hover:text-brand-600",
  danger:
    "text-icon-tertiary hover:bg-badge-error-background hover:text-badge-error-text",
  success:
    "text-icon-tertiary hover:bg-badge-success-background hover:text-badge-success-text",
} as const;

export interface TableIconActionProps {
  label: string;
  ariaLabel?: string;
  icon: ReactNode;
  onClick: () => void;
  tone?: keyof typeof toneClasses;
  disabled?: boolean;
  disabledReason?: string;
  className?: string;
}

export function TableIconAction({
  label,
  ariaLabel,
  icon,
  onClick,
  tone = "default",
  disabled = false,
  disabledReason,
  className,
}: TableIconActionProps) {
  const tooltipText = disabled && disabledReason ? disabledReason : label;

  const button = (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel ?? label}
      title={tooltipText}
      className={cn(
        "inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:pointer-events-none disabled:opacity-40",
        toneClasses[tone],
        className,
      )}
    >
      {icon}
    </button>
  );

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {disabled ? (
          <span className="inline-flex cursor-not-allowed">{button}</span>
        ) : (
          button
        )}
      </TooltipTrigger>
      <TooltipContent>
        <p>{tooltipText}</p>
      </TooltipContent>
    </Tooltip>
  );
}
