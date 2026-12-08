"use client";

import { type ReactNode, useState } from "react";
import { DialogTrigger } from "react-aria-components";
import { Button } from "@/components/tailgrids/core/button";
import { Dialog, DialogTitle } from "@/components/common/dialog";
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
      <Dialog
        isKeyboardDismissDisabled={pending}
        showCloseButton={!pending}
      >
        <DialogTitle className="pr-8">{title}</DialogTitle>
        <AdminFormPending.Provider value={setPending}>
          <div className="mt-4">
            {children(close)}
          </div>
        </AdminFormPending.Provider>
      </Dialog>
    </DialogTrigger>
  );
}
