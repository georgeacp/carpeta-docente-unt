"use client";

import { useState } from "react";
import { useI18n } from "@/context/i18n-context";
import { useAuth } from "@/context/auth-context";
import { AdminForm } from "./admin-form";
import { useSubmission } from "@/hooks/use-submission";
import { Badge } from "@/components/tailgrids/core/badge";
import { Button } from "@/components/tailgrids/core/button";
import { Card, CardHeader, CardTitle } from "@/components/tailgrids/core/card";
import { Dialog, DialogTitle } from "@/components/tailgrids/core/dialog";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRoot,
  TableRow,
} from "@/components/tailgrids/core/table";
import { CatalogoAdmin, apiActualizarCurso, apiCrearCurso } from "@/lib/api";
import { toast } from "sonner";

const inputClass =
  "min-h-11 w-full rounded-lg border border-input-border bg-input-background px-3 py-2 text-base text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:text-sm";

type CursoItem = CatalogoAdmin["cursos"][number];

export function Cursos({
  catalogo,
  onUpdated,
}: {
  catalogo: CatalogoAdmin;
  onUpdated: () => void;
}) {
  const { t } = useI18n();
  const curso = useSubmission();
  const { usuario: cuenta } = useAuth();
  const [curCodigo, setCurCodigo] = useState("");
  const [curNombre, setCurNombre] = useState("");
  const [curCiclo, setCurCiclo] = useState(7);
  const [editando, setEditando] = useState<CursoItem | null>(null);

  const handleCrearCurso = async (e: React.FormEvent) => {
    e.preventDefault();

    await curso.run(async () => {
      await apiCrearCurso({
        codigo: curCodigo,
        nombre: curNombre,
        escuela: cuenta?.escuela ?? "Ingeniería de Sistemas",
        ciclo: Number(curCiclo),
      });
      setCurCodigo("");
      setCurNombre("");
      toast.success("Curso registrado en el catálogo de la escuela.");
      onUpdated();
    });
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="mb-4">
          <CardTitle>Registrar Nuevo Curso UNT</CardTitle>
        </CardHeader>
        <AdminForm
          id="curso"
          state={curso}
          onSubmit={handleCrearCurso}
          className="space-y-3"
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
              Nombre de la Asignatura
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
          <Button
            type="submit"
            variant="primary"
            size="md"
            className="min-h-11 w-full"
          >
            Guardar Curso
          </Button>
        </AdminForm>
      </Card>

      <Card>
        <CardHeader className="mb-3">
          <CardTitle>
            Catálogo de Cursos ({catalogo?.cursos.length || 0})
          </CardTitle>
        </CardHeader>
        <TableRoot>
          <TableHeader>
            <TableRow>
              <TableHead>Código</TableHead>
              <TableHead>Asignatura</TableHead>
              <TableHead>Ciclo</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!catalogo.cursos.length && (
              <TableRow>
                <TableCell colSpan={4}>{t("modules.emptyCatalog")}</TableCell>
              </TableRow>
            )}
            {catalogo?.cursos.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  <Badge color="primary" size="sm">
                    {c.codigo}
                  </Badge>
                </TableCell>
                <TableCell className="font-medium text-text-primary">
                  {c.nombre}
                </TableCell>
                <TableCell>{c.ciclo}°</TableCell>
                <TableCell className="text-right">
                  <Button
                    size="xs"
                    appearance="outline"
                    className="min-h-11"
                    onPress={() => setEditando(c)}
                  >
                    Editar
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </TableRoot>
      </Card>

      <Dialog
        isOpen={editando !== null}
        onOpenChange={(open) => {
          if (!open) setEditando(null);
        }}
      >
        {editando && (
          <EditCursoDialog
            key={editando.id}
            item={editando}
            onClose={() => setEditando(null)}
            onSaved={() => {
              setEditando(null);
              onUpdated();
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function EditCursoDialog({
  item,
  onClose,
  onSaved,
}: {
  item: CursoItem;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [codigo, setCodigo] = useState(item.codigo);
  const [nombre, setNombre] = useState(item.nombre);
  const [ciclo, setCiclo] = useState(item.ciclo);
  const [escuela, setEscuela] = useState(item.escuela);
  const state = useSubmission();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await state.run(async () => {
      await apiActualizarCurso(item.id, {
        codigo,
        nombre,
        escuela,
        ciclo: Number(ciclo),
      });
      toast.success("Curso actualizado.");
      onSaved();
    });
  };

  return (
    <>
      <DialogTitle>Editar curso {item.codigo}</DialogTitle>
      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label htmlFor="edit-cur-codigo" className="mb-1 block text-sm font-medium text-text-secondary">
              Código
            </label>
            <input
              id="edit-cur-codigo"
              type="text"
              required
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="edit-cur-ciclo" className="mb-1 block text-sm font-medium text-text-secondary">
              Ciclo
            </label>
            <input
              id="edit-cur-ciclo"
              type="number"
              min={1}
              max={12}
              required
              value={ciclo}
              onChange={(e) => setCiclo(Number(e.target.value))}
              className={inputClass}
            />
          </div>
        </div>
        <div>
          <label htmlFor="edit-cur-nombre" className="mb-1 block text-sm font-medium text-text-secondary">
            Nombre de la Asignatura
          </label>
          <input
            id="edit-cur-nombre"
            type="text"
            required
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="edit-cur-escuela" className="mb-1 block text-sm font-medium text-text-secondary">
            Escuela
          </label>
          <input
            id="edit-cur-escuela"
            type="text"
            required
            value={escuela}
            onChange={(e) => setEscuela(e.target.value)}
            className={inputClass}
          />
        </div>
        {state.error && (
          <p role="alert" className="text-sm text-badge-warning-text">
            {state.error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" className="min-h-11" isDisabled={state.pending} onPress={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" className="min-h-11" isDisabled={state.pending}>
            {state.pending ? "Guardando…" : "Guardar cambios"}
          </Button>
        </div>
      </form>
    </>
  );
}
