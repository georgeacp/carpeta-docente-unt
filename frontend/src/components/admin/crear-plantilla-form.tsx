"use client";

import { useState, type FormEvent } from "react";
import { useSubmission } from "@/hooks/use-submission";
import { toast } from "sonner";
import { AdminCreateActions, AdminForm, adminInputClass as inputClass } from "./admin-form";
import { apiCrearPlantilla, type CatalogoAdmin } from "@/lib/api";

export const TIPOS_DISPONIBLES = ["pdf", "docx", "xlsx", "png", "jpg"] as const;

export function CrearPlantillaForm({
  catalogo,
  onCreated,
  onCancel,
}: {
  catalogo: CatalogoAdmin;
  onCreated: () => void;
  onCancel: () => void;
}) {
  const state = useSubmission();
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [orden, setOrden] = useState(() => (catalogo.plantillas.length || 0) + 1);
  const [obligatoria, setObligatoria] = useState(true);
  const [tipos, setTipos] = useState<string[]>(["pdf", "docx"]);
  const [formatosInvalidos, setFormatosInvalidos] = useState(false);
  const formatosErrorId = formatosInvalidos ? "plantilla-formatos-error" : undefined;

  const toggleTipo = (tipo: string) => {
    setTipos((current) => current.includes(tipo)
      ? current.filter((item) => item !== tipo)
      : [...current, tipo]);
    setFormatosInvalidos(false);
  };

  const handleCrear = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!tipos.length) {
      state.clearError();
      setFormatosInvalidos(true);
      return;
    }

    await state.run(async () => {
      await apiCrearPlantilla({
        nombre,
        descripcion: descripcion.trim() || null,
        obligatoria,
        orden: Number(orden),
        tipos_permitidos: tipos.join(","),
      });
      toast.success("Ítem documental registrado.");
      onCreated();
    });
  };

  return (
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
          Descripción e indicaciones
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
      <fieldset className="min-w-0" aria-describedby={formatosErrorId}>
        <legend className="mb-2 text-sm font-medium text-text-secondary">
          Formatos permitidos
        </legend>
        <div className="flex flex-wrap gap-3">
          {TIPOS_DISPONIBLES.map((tipo) => (
            <label key={tipo} className="flex min-h-11 items-center gap-1.5 text-sm text-text-primary">
              <input
                type="checkbox"
                aria-invalid={formatosInvalidos || undefined}
                aria-describedby={formatosErrorId}
                checked={tipos.includes(tipo)}
                onChange={() => toggleTipo(tipo)}
                className="size-4 rounded border-input-border"
              />
              {tipo.toUpperCase()}
            </label>
          ))}
        </div>
        {formatosInvalidos && (
          <p id={formatosErrorId} role="alert" className="mt-2 text-sm text-badge-warning-text">
            Seleccione al menos un formato de archivo permitido.
          </p>
        )}
      </fieldset>
      <AdminCreateActions onCancel={onCancel}>Agregar ítem documental</AdminCreateActions>
    </AdminForm>
  );
}
