"use client";

import { useState } from "react";
import { adminInputClass as inputClass } from "./admin-form";
import { CrearCursoAction } from "./crear-curso-action";
import { TableActionGroup, TableIconAction } from "@/components/common/table-actions";
import { PenToSquare } from "@tailgrids/icons";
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
  const [editando, setEditando] = useState<CursoItem | null>(null);

  return (
    <>
      <Card>
        <CardHeader className="mb-4">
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
                <TableHead>Asignatura</TableHead>
                <TableHead className="hidden sm:table-cell">Ciclo</TableHead>
                <TableHead className="w-20 text-right sm:w-auto">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {catalogo.cursos.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="hidden sm:table-cell">
                    <Badge color="primary" size="sm" className="px-2.5 tabular-nums">
                      {c.codigo}
                    </Badge>
                  </TableCell>
                  <TableCell className="break-words font-medium text-text-primary">
                    {c.nombre}
                    <p className="mt-0.5 text-xs font-normal text-text-tertiary sm:hidden">
                      {c.codigo} · {`Ciclo ${String(c.ciclo)}`}
                    </p>
                  </TableCell>
                  <TableCell className="hidden tabular-nums text-text-secondary sm:table-cell">
                    {c.ciclo}°
                  </TableCell>
                  <TableCell className="text-right">
                    <TableActionGroup>
                      <TableIconAction
                        label="Editar curso"
                        ariaLabel={`Editar curso ${c.codigo}`}
                        icon={<PenToSquare size={18} aria-hidden="true" focusable="false" />}
                        onClick={() => setEditando(c)}
                      />
                    </TableActionGroup>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </TableRoot>
        ) : (
          <p className="py-4 text-sm text-text-secondary">Aún no hay registros. Use la acción de creación para agregar el primero.</p>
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
