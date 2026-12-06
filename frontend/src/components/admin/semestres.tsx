"use client";

import { useState } from "react";
import { adminInputClass as inputClass } from "./admin-form";
import { CatalogCreateAction } from "./catalog-create-action";
import { TableActionGroup, TableIconAction } from "@/components/common/table-actions";
import { CheckCircle1, PenToSquare } from "@tailgrids/icons";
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
import {
  CatalogoAdmin,
  apiActivarSemestre,
  apiActualizarSemestre,
} from "@/lib/api";
import { toast } from "sonner";
import {
  academicDeadline,
  addMonthsIso,
  extractLimaDateAndTime,
  formatAcademicDeadline,
  validateSemester,
} from "@/lib/academic-dates";

type SemestreItem = CatalogoAdmin["semestres"][number];

export function Semestres({
  catalogo,
  onUpdated,
}: {
  catalogo: CatalogoAdmin;
  onUpdated: () => void;
}) {
  const [editando, setEditando] = useState<SemestreItem | null>(null);
  const activarRapido = async (item: SemestreItem) => {
    try {
      await apiActivarSemestre(item.id);
      toast.success(`Semestre ${item.nombre} activado.`);
      onUpdated();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "No se pudo activar el semestre.",
      );
    }
  };

  return (
    <>
      <Card>
        <CardHeader className="mb-4">
          <CardTitle>Semestres registrados</CardTitle>
          <CatalogCreateAction section="semestres" catalogo={catalogo} onCreated={onUpdated} />
        </CardHeader>
        <TableRoot className="whitespace-nowrap">
          <TableHeader>
            <TableRow>
              <TableHead>Semestre</TableHead>
              <TableHead>Inicio</TableHead>
              <TableHead>Fin</TableHead>
              <TableHead>Fecha Límite</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!catalogo.semestres.length && (
              <TableRow data-empty="true">
                <TableCell colSpan={6} className="py-6 text-center text-text-secondary">
                  Aún no hay registros. Use la acción de creación para agregar el primero.
                </TableCell>
              </TableRow>
            )}
            {catalogo?.semestres.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="font-medium text-text-primary">
                  {s.nombre}
                </TableCell>
                <TableCell className="tabular-nums text-text-secondary">
                  {s.inicio}
                </TableCell>
                <TableCell className="tabular-nums text-text-secondary">
                  {s.fin}
                </TableCell>
                <TableCell className="tabular-nums text-text-secondary">
                  {formatAcademicDeadline(s.fecha_limite) + " (Perú)"}
                </TableCell>
                <TableCell>
                  <Badge color={s.activo ? "success" : "gray"} size="sm" className="px-2.5">
                    {s.activo ? "Vigente" : "Cerrado"}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <TableActionGroup>
                    <TableIconAction
                      label="Editar semestre"
                      ariaLabel={`Editar semestre ${s.nombre}`}
                      icon={<PenToSquare size={18} aria-hidden="true" focusable="false" />}
                      onClick={() => setEditando(s)}
                    />
                    {!s.activo && (
                      <TableIconAction
                        label="Activar semestre"
                        ariaLabel={`Activar semestre ${s.nombre}`}
                        icon={<CheckCircle1 size={18} aria-hidden="true" focusable="false" />}
                        tone="success"
                        onClick={() => void activarRapido(s)}
                      />
                    )}
                  </TableActionGroup>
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
        className="max-h-[90vh] overflow-y-auto"
      >
        {editando && (
          <EditSemestreDialog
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

function EditSemestreDialog({
  item,
  onClose,
  onSaved,
}: {
  item: SemestreItem;
  onClose: () => void;
  onSaved: () => void;
}) {
  const initialDeadline = extractLimaDateAndTime(item.fecha_limite);
  const [nombre, setNombre] = useState(item.nombre);
  const [inicio, setInicio] = useState(item.inicio);
  const [fin, setFin] = useState(item.fin);
  const [limiteFecha, setLimiteFecha] = useState(initialDeadline.date);
  const [limiteHora, setLimiteHora] = useState(initialDeadline.time);
  const [activo, setActivo] = useState(item.activo);
  const state = useSubmission();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await state.run(async () => {
      validateSemester(inicio, fin, limiteFecha);
      await apiActualizarSemestre(item.id, {
        nombre,
        inicio,
        fin,
        fecha_limite:
          limiteFecha === initialDeadline.date && limiteHora === initialDeadline.time
            ? item.fecha_limite
            : academicDeadline(limiteFecha, limiteHora),
        activo,
      });
      toast.success(`Semestre ${nombre} actualizado.`);
      onSaved();
    });
  };

  return (
    <>
      <DialogTitle>Editar semestre {item.nombre}</DialogTitle>
      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="edit-sem-nombre" className="mb-1 block text-sm font-medium text-text-secondary">
            Denominación
          </label>
          <input
            id="edit-sem-nombre"
            type="text"
            required
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            className={inputClass}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="edit-sem-inicio" className="mb-1 block text-sm font-medium text-text-secondary">
              Inicio
            </label>
            <input
              id="edit-sem-inicio"
              type="date"
              required
              value={inicio}
              onChange={(e) => {
                const v = e.target.value;
                setInicio(v);
                const nuevoFin = addMonthsIso(v, 4);
                if (nuevoFin) {
                  setFin(nuevoFin);
                  if (limiteFecha < nuevoFin) setLimiteFecha(nuevoFin);
                }
              }}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="edit-sem-fin" className="mb-1 block text-sm font-medium text-text-secondary">
              Término (4 meses)
            </label>
            <input
              id="edit-sem-fin"
              type="date"
              required
              min={inicio}
              value={fin}
              onChange={(e) => {
                const v = e.target.value;
                setFin(v);
                if (limiteFecha < v) setLimiteFecha(v);
              }}
              className={inputClass}
            />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="edit-sem-lim-fecha" className="mb-1 block text-sm font-medium text-text-secondary">
              Fecha límite (Perú)
            </label>
            <input
              id="edit-sem-lim-fecha"
              type="date"
              required
              min={fin}
              value={limiteFecha}
              onChange={(e) => setLimiteFecha(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="edit-sem-lim-hora" className="mb-1 block text-sm font-medium text-text-secondary">
              Hora límite (Perú)
            </label>
            <input
              id="edit-sem-lim-hora"
              type="time"
              required
              value={limiteHora}
              onChange={(e) => setLimiteHora(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm text-text-primary">
          <input
            type="checkbox"
            checked={activo}
            onChange={(e) => setActivo(e.target.checked)}
            className="size-4 rounded border-input-border"
          />
          Semestre vigente activo
        </label>
        {state.error && (
          <p role="alert" className="text-sm text-badge-warning-text">
            {state.error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2 pt-2">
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
