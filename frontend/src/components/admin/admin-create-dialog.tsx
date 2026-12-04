"use client";

import { type ReactNode, useState } from "react";
import { DialogTrigger, ModalOverlay } from "react-aria-components";
import { Button } from "@/components/tailgrids/core/button";
import { Dialog, DialogTitle } from "@/components/tailgrids/core/dialog";
import { AdminFormPending } from "./admin-form";

export function AdminCreateDialog({
  title,
  children,
}: {
  title: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const close = () => {
    setOpen(false);
    setPending(false);
  };

  return (
    <DialogTrigger isOpen={open} onOpenChange={(next) => {
      if (pending) return;
      setOpen(next);
    }}>
      <Button size="xl" className="w-full sm:w-auto">{title}</Button>
      <ModalOverlay
        className="fixed inset-0 z-50 bg-slate-950/55 duration-100 data-entering:animate-in data-entering:fade-in-0 data-exiting:animate-out data-exiting:fade-out-0"
        isKeyboardDismissDisabled={pending}
      >
        <Dialog
          showCloseButton={false}
          className="max-h-[calc(100dvh-2rem)] space-y-5 overflow-y-auto overscroll-contain border-card-border bg-card-background p-4 shadow-xl [--input-background:var(--card-surface-area)] sm:p-6"
        >
          <DialogTitle className="leading-6 text-text-primary">{title}</DialogTitle>
          <AdminFormPending.Provider value={setPending}>
            {children(close)}
          </AdminFormPending.Provider>
        </Dialog>
      </ModalOverlay>
    </DialogTrigger>
  );
}
