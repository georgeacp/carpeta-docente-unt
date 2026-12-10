"use client";

import { Button, type ButtonProps } from "@/components/tailgrids/core/button";
import { cn } from "@/utils/cn";

interface PendingButtonProps extends Omit<ButtonProps, "children" | "className"> {
  children: string;
  pendingLabel: string;
  className?: string;
}

export function PendingButton({ children, pendingLabel, isPending, className, ...props }: PendingButtonProps) {
  return (
    <Button
      {...props}
      isPending={isPending}
      className={cn("group data-pending:cursor-wait", className)}
    >
      <span className="inline-grid place-items-center">
        <span className={cn("col-start-1 row-start-1", isPending && "invisible")}>{children}</span>
        <span className={cn("col-start-1 row-start-1 inline-flex items-center gap-2", !isPending && "invisible")}>
          <span
            aria-hidden="true"
            className="size-4 shrink-0 rounded-full border-2 border-current border-r-transparent motion-safe:group-data-pending:animate-spin"
          />
          {pendingLabel}
        </span>
      </span>
    </Button>
  );
}
