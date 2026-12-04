"use client";

import { useState, type FormEvent } from "react";
import { DialogTrigger, ModalOverlay } from "react-aria-components";
import { toast } from "sonner";
import { Button } from "@/components/tailgrids/core/button";
import { Dialog, DialogTitle } from "@/components/tailgrids/core/dialog";
import { useAuth } from "@/context/auth-context";
import { useI18n } from "@/context/i18n-context";
import { useSubmission } from "@/hooks/use-submission";
import { apiCrearCurso } from "@/lib/api";
import { AdminCreateActions, AdminForm, adminInputClass as inputClass } from "./admin-form";

export function CrearCursoAction({ onCreated }: { onCreated: () => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const curso = useSubmission();
  const { usuario: cuenta } = useAuth();
  const [curCodigo, setCurCodigo] = useState("");
  const [curNombre, setCurNombre] = useState("");
  const [curCiclo, setCurCiclo] = useState(7);

  const changeOpen = (next: boolean) => {
    if (curso.pending) return;
    if (next) {
      setCurCodigo("");
      setCurNombre("");
      setCurCiclo(7);
      curso.clearError();
    }
    setOpen(next);
  };

  const handleCrearCurso = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    await curso.run(async () => {
      await apiCrearCurso({
        codigo: curCodigo,
        nombre: curNombre,
        escuela: cuenta?.escuela ?? "Ingeniería de Sistemas",
        ciclo: Number(curCiclo),
      });
      setOpen(false);
      toast.success("Curso registrado en el catálogo de la escuela.");
      onCreated();
    });
  };

  return (
    <DialogTrigger isOpen={open} onOpenChange={changeOpen}>
      <Button size="xl" className="w-full sm:w-auto">{t("catalogCreate.cursos")}</Button>
      <ModalOverlay
        className="fixed inset-0 z-50 bg-black/40"
        isKeyboardDismissDisabled={curso.pending}
      >
        <Dialog showCloseButton={false} className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <DialogTitle className="leading-6 text-text-primary">{t("catalogCreate.cursos")}</DialogTitle>
          <AdminForm
            id="curso"
            state={curso}
            onSubmit={handleCrearCurso}
            className="mt-5"
          >
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label
                  htmlFor="admin-curCodigo"
                  className="mb-1 block text-sm font-medium text-text-secondary"
                >
                  Código (Ej. ING-601)
                </label>
                <input
                  id="admin-curCodigo"
                  aria-describedby="curso-feedback"
                  type="text"
                  value={curCodigo}
                  onChange={(e) => setCurCodigo(e.target.value)}
                  required
                  className={inputClass}
                />
              </div>
              <div>
                <label
                  htmlFor="admin-curCiclo"
                  className="mb-1 block text-sm font-medium text-text-secondary"
                >
                  Ciclo
                </label>
                <input
                  id="admin-curCiclo"
                  aria-describedby="curso-feedback"
                  type="number"
                  min={1}
                  max={12}
                  value={curCiclo}
                  onChange={(e) => setCurCiclo(Number(e.target.value))}
                  required
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label
                htmlFor="admin-curNombre"
                className="mb-1 block text-sm font-medium text-text-secondary"
              >
                Nombre de la asignatura
              </label>
              <input
                id="admin-curNombre"
                aria-describedby="curso-feedback"
                type="text"
                value={curNombre}
                onChange={(e) => setCurNombre(e.target.value)}
                required
                className={inputClass}
              />
            </div>
            <AdminCreateActions onCancel={() => setOpen(false)}>Guardar curso</AdminCreateActions>
          </AdminForm>
        </Dialog>
      </ModalOverlay>
    </DialogTrigger>
  );
}
