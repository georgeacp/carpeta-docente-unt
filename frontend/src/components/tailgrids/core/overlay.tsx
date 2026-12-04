import { cn } from "@/utils/cn";
import {
  composeRenderProps,
  DialogTrigger as AriaDialogTrigger,
  ModalOverlay as AriaModalOverlay,
  type DialogTriggerProps as AriaDialogTriggerProps,
  type ModalOverlayProps as AriaModalOverlayProps
} from "react-aria-components";

export interface OverlayWrapperProps extends AriaDialogTriggerProps {}

export function OverlayWrapper({ ...props }: OverlayWrapperProps) {
  return <AriaDialogTrigger {...props} />;
}

export interface BackdropProps extends AriaModalOverlayProps {}

export function Backdrop({
  className,
  isDismissable = true,
  ...props
}: BackdropProps) {
  return (
    <AriaModalOverlay
      isDismissable={isDismissable}
      className={composeRenderProps(className, (cls) =>
        cn(
          "fixed inset-0 z-50 bg-black/50 backdrop-blur-sm duration-100 data-entering:animate-in data-entering:fade-in-0 data-exiting:animate-out data-exiting:fade-out-0 in-data-[theme=dark]:bg-black/70",
          cls
        ),
      )}
      {...props}
    />
  );
}
