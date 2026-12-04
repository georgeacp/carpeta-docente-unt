"use client";

import { useState } from "react";
import { useI18n } from "@/context/i18n-context";
import { adminInputClass as inputClass } from "./admin-form";
import { CrearCursoAction } from "./crear-curso-action";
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
import { CatalogoAdmin, apiActualizarCurso } from "@/lib/api";
import { toast } from "sonner";

type CursoItem = CatalogoAdmin["cursos"][number];

export function Cursos({
  catalogo,
  onUpdated,
}: {
  catalogo: CatalogoAdmin;
  onUpdated: () => void;
}) {
  const { t } = useI18n();
  const [editando, setEditando] = useState<CursoItem | null>(null);

  return (
    <>
      <Card>
        <CardHeader className="mb-3">
          <CardTitle>
            Catálogo de Cursos ({catalogo?.cursos.length || 0})
          </CardTitle>
          <CrearCursoAction onCreated={onUpdated} />
        </CardHeader>
        {catalogo.cursos.length > 0 ? (
          <TableRoot className="w-full table-fixed sm:table-auto">
            <TableHeader>
              <TableRow>
                <TableHead className="hidden sm:table-cell">Código</TableHead>
                <TableHead className="px-3 sm:px-5">Asignatura</TableHead>
                <TableHead className="hidden sm:table-cell">Ciclo</TableHead>
                <TableHead className="w-22 px-3 text-right sm:w-auto sm:px-5">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {catalogo.cursos.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="hidden sm:table-cell">
                    <Badge color="primary" size="sm">
                      {c.codigo}
                    </Badge>
                  </TableCell>
                  <TableCell className="break-words px-3 font-medium text-text-primary sm:px-5">
                    {c.nombre}
                    <p className="mt-1 text-xs font-normal text-text-secondary sm:hidden">
                      {c.codigo} · {t("catalogCreate.cycle", { cycle: String(c.ciclo) })}
                    </p>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">{c.ciclo}°</TableCell>
                  <TableCell className="px-3 text-right sm:px-5">
                    <Button
                      size="xs"
                      appearance="outline"
                      className="ml-auto min-h-11"
                      onPress={() => setEditando(c)}
                    >
                      Editar
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </TableRoot>
        ) : (
          <p className="py-4 text-sm text-text-secondary">{t("modules.emptyCatalog")}</p>
        )}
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
    </>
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
