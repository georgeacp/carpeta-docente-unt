"use client";

import { useState } from "react";
import { adminInputClass as inputClass } from "./admin-form";
import { TIPOS_DISPONIBLES } from "./crear-plantilla-form";
import { useSubmission } from "@/hooks/use-submission";
import { Button } from "@/components/tailgrids/core/button";
import { DialogTitle } from "@/components/common/dialog";
import {
  CatalogoAdmin,
  apiActualizarPlantilla,
} from "@/lib/api";
import { toast } from "sonner";

type PlantillaItem = CatalogoAdmin["plantillas"][number];

function parseTipos(raw: string): string[] {
  return raw
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
}

export function EditPlantillaDialog({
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
            Nombre del ítem documental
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
            Descripción e indicaciones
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
