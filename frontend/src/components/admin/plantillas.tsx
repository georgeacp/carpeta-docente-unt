"use client";

import { useState } from "react";
import { useI18n } from "@/context/i18n-context";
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
import {
  CatalogoAdmin,
  apiActualizarPlantilla,
  apiCrearPlantilla,
} from "@/lib/api";
import { toast } from "sonner";

const TIPOS_DISPONIBLES = ["pdf", "docx", "xlsx", "png", "jpg"] as const;
const inputClass =
  "min-h-11 w-full rounded-lg border border-input-border bg-input-background px-3 py-2 text-base text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:text-sm";

type PlantillaItem = CatalogoAdmin["plantillas"][number];

function parseTipos(raw: string): string[] {
  return raw
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
}

export function Plantillas({
  catalogo,
  onUpdated,
}: {
  catalogo: CatalogoAdmin;
  onUpdated: () => void;
}) {
  const { t } = useI18n();
  const state = useSubmission();
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [orden, setOrden] = useState(() => (catalogo.plantillas.length || 0) + 1);
  const [obligatoria, setObligatoria] = useState(true);
  const [tipos, setTipos] = useState<string[]>(["pdf", "docx"]);
  const [editando, setEditando] = useState<PlantillaItem | null>(null);

  const toggleTipo = (tipo: string, current: string[], setFn: (next: string[]) => void) => {
    setFn(current.includes(tipo) ? current.filter((x) => x !== tipo) : [...current, tipo]);
  };

  const handleCrear = async (e: React.FormEvent) => {
    e.preventDefault();
    await state.run(async () => {
      if (!tipos.length) {
        throw new Error("Seleccione al menos un formato de archivo permitido.");
      }
      await apiCrearPlantilla({
        nombre,
        descripcion: descripcion.trim() || null,
        obligatoria,
        orden: Number(orden),
        tipos_permitidos: tipos.join(","),
      });
      setNombre("");
      setDescripcion("");
      setOrden((prev) => prev + 1);
      toast.success("Ítem documental registrado.");
      onUpdated();
    });
  };

  return (
    <div className="grid grid-cols-1 gap-5 2xl:grid-cols-12">
      <div className="2xl:col-span-5">
        <Card>
          <CardHeader className="mb-4">
            <CardTitle>Nuevo ítem documental</CardTitle>
          </CardHeader>
          <AdminForm
            id="plantilla"
            state={state}
            onSubmit={handleCrear}
            className="space-y-4"
          >
            <div>
              <label htmlFor="admin-plt-nombre" className="mb-1 block text-sm font-medium text-text-secondary">
                Nombre del ítem documental
              </label>
              <input
                id="admin-plt-nombre"
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="admin-plt-desc" className="mb-1 block text-sm font-medium text-text-secondary">
                Descripción / indicaciones
              </label>
              <textarea
                id="admin-plt-desc"
                rows={2}
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                className="w-full rounded-lg border border-input-border bg-input-background px-3 py-2 text-base text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="admin-plt-orden" className="mb-1 block text-sm font-medium text-text-secondary">
                  Orden
                </label>
                <input
                  id="admin-plt-orden"
                  type="number"
                  min={1}
                  max={500}
                  required
                  value={orden}
                  onChange={(e) => setOrden(Number(e.target.value))}
                  className={inputClass}
                />
              </div>
              <div className="flex items-end">
                <label className="flex min-h-11 items-center gap-2 text-sm text-text-primary">
                  <input
                    type="checkbox"
                    checked={obligatoria}
                    onChange={(e) => setObligatoria(e.target.checked)}
                    className="size-4 rounded border-input-border"
                  />
                  Ítem obligatorio
                </label>
              </div>
            </div>
            <div>
              <span className="mb-2 block text-sm font-medium text-text-secondary">
                Formatos permitidos
              </span>
              <div className="flex flex-wrap gap-3">
                {TIPOS_DISPONIBLES.map((tipo) => (
                  <label key={tipo} className="flex min-h-11 items-center gap-1.5 text-sm text-text-primary">
                    <input
                      type="checkbox"
                      checked={tipos.includes(tipo)}
                      onChange={() => toggleTipo(tipo, tipos, setTipos)}
                      className="size-4 rounded border-input-border"
                    />
                    {tipo.toUpperCase()}
                  </label>
                ))}
              </div>
            </div>
            <Button type="submit" variant="primary" size="md" className="min-h-11 w-full">
              Agregar ítem documental
            </Button>
          </AdminForm>
        </Card>
      </div>

      <div className="2xl:col-span-7">
        <Card>
          <CardHeader className="mb-4">
            <CardTitle>
              Catálogo de ítems documentales ({catalogo.plantillas.length})
            </CardTitle>
          </CardHeader>
          <TableRoot>
            <TableHeader>
              <TableRow>
                <TableHead>Orden</TableHead>
                <TableHead>Ítem documental</TableHead>
                <TableHead>Exigencia</TableHead>
                <TableHead>Formatos</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!catalogo.plantillas.length && (
                <TableRow>
                  <TableCell colSpan={5}>{t("modules.emptyCatalog")}</TableCell>
                </TableRow>
              )}
              {catalogo.plantillas.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="tabular-nums text-text-secondary">
                    {p.orden}
                  </TableCell>
                  <TableCell>
                    <div className="font-medium text-text-primary">{p.nombre}</div>
                    {p.descripcion && (
                      <div className="text-xs text-text-tertiary">{p.descripcion}</div>
                    )}
                    {p.es_oficial && (
                      <div className="mt-1">
                        <Badge color="primary" size="sm">
                          Formato oficial 2026-II
                        </Badge>
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge color={p.obligatoria ? "warning" : "gray"} size="sm">
                      {p.obligatoria ? "Obligatorio" : "Opcional"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs uppercase text-text-secondary">
                    {p.tipos_permitidos}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="xs"
                      appearance="outline"
                      className="min-h-11"
                      onPress={() => setEditando({ ...p })}
                    >
                      Editar
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </TableRoot>
        </Card>
      </div>

      <Dialog
        isOpen={editando !== null}
        onOpenChange={(open) => {
          if (!open) setEditando(null);
        }}
        className="max-h-[90vh] overflow-y-auto"
      >
        {editando && (
          <EditPlantillaDialog
            key={editando.id}
            item={editando}
            onClose={() => setEditando(null)}
            onSaved={() => {
              setEditando((actual) => actual === editando ? null : actual);
              onUpdated();
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function EditPlantillaDialog({
  item,
  onClose,
  onSaved,
}: {
  item: PlantillaItem;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [nombre, setNombre] = useState(item.nombre);
  const [descripcion, setDescripcion] = useState(item.descripcion ?? "");
  const [orden, setOrden] = useState(item.orden);
  const [obligatoria, setObligatoria] = useState(item.obligatoria);
  const [tipos, setTipos] = useState<string[]>(() => parseTipos(item.tipos_permitidos));
  const state = useSubmission();

  const toggleTipo = (tipo: string) => {
    setTipos((prev) =>
      prev.includes(tipo) ? prev.filter((x) => x !== tipo) : [...prev, tipo],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await state.run(async () => {
      if (!tipos.length) {
        throw new Error("Seleccione al menos un formato permitido.");
      }
      await apiActualizarPlantilla(item.id, {
        nombre,
        descripcion: descripcion.trim() || null,
        obligatoria,
        orden: Number(orden),
        tipos_permitidos: tipos.join(","),
      });
      toast.success("Ítem documental actualizado.");
      onSaved();
    });
  };

  return (
    <>
      <DialogTitle>Editar ítem documental</DialogTitle>
      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="edit-plt-nombre" className="mb-1 block text-sm font-medium text-text-secondary">
            Nombre
          </label>
          <input
            id="edit-plt-nombre"
            type="text"
            required
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="edit-plt-desc" className="mb-1 block text-sm font-medium text-text-secondary">
            Descripción
          </label>
          <textarea
            id="edit-plt-desc"
            rows={2}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            className="w-full rounded-lg border border-input-border bg-input-background px-3 py-2 text-base text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="edit-plt-orden" className="mb-1 block text-sm font-medium text-text-secondary">
              Orden
            </label>
            <input
              id="edit-plt-orden"
              type="number"
              min={1}
              max={500}
              required
              value={orden}
              onChange={(e) => setOrden(Number(e.target.value))}
              className={inputClass}
            />
          </div>
          <div className="flex items-end">
            <label className="flex min-h-11 items-center gap-2 text-sm text-text-primary">
              <input
                type="checkbox"
                checked={obligatoria}
                disabled={Boolean(item.es_oficial || item.en_uso)}
                onChange={(e) => setObligatoria(e.target.checked)}
                className="size-4 rounded border-input-border"
              />
              Obligatorio
            </label>
          </div>
        </div>
        <div>
          <span className="mb-2 block text-sm font-medium text-text-secondary">
            Formatos permitidos
          </span>
          <div className="flex flex-wrap gap-3">
            {TIPOS_DISPONIBLES.map((tipo) => (
              <label key={tipo} className="flex min-h-11 items-center gap-1.5 text-sm text-text-primary">
                <input
                  type="checkbox"
                  checked={tipos.includes(tipo)}
                  disabled={Boolean(item.en_uso)}
                  onChange={() => toggleTipo(tipo)}
                  className="size-4 rounded border-input-border"
                />
                {tipo.toUpperCase()}
              </label>
            ))}
          </div>
          {item.en_uso && (
            <p className="mt-1 text-xs text-text-tertiary">
              La exigencia y los formatos permitidos no se modifican cuando el ítem ya está en uso.
            </p>
          )}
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
