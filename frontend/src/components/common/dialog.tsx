"use client";

import { Dialog as BaseDialog, type DialogProps } from "@/components/tailgrids/core/dialog";
import { Backdrop, type BackdropProps } from "@/components/tailgrids/core/overlay";
import { cn } from "@/utils/cn";

export { DialogTitle } from "@/components/tailgrids/core/dialog";

export const dialogBackdropClass = "bg-black/50 backdrop-blur-sm in-data-[theme=dark]:bg-black/70";
export const dialogSurfaceClass = "border-border-primary bg-background-white-primary";

type AppDialogProps = DialogProps & Pick<BackdropProps, "isDismissable" | "isKeyboardDismissDisabled">;

export function Dialog({
  isOpen,
  defaultOpen,
  onOpenChange,
  isDismissable = false,
  isKeyboardDismissDisabled,
  className,
  ...props
}: AppDialogProps) {
  return (
    <Backdrop
      isOpen={isOpen}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
      isDismissable={isDismissable}
      isKeyboardDismissDisabled={isKeyboardDismissDisabled}
      className={dialogBackdropClass}
    >
      <BaseDialog
        {...props}
        className={cn(
          dialogSurfaceClass,
          "max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain p-4 sm:p-6",
          className,
        )}
      />
    </Backdrop>
  );
}
