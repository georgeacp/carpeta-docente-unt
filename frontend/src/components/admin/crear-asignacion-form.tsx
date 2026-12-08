"use client";

import { useState, type FormEvent } from "react";
import { useSubmission } from "@/hooks/use-submission";
import { toast } from "sonner";
import { AdminCreateActions, AdminForm, adminInputClass as inputClass } from "./admin-form";
import { SelectField } from "@/components/common/select-field";
import { apiCrearAsignacion, type CatalogoAdmin } from "@/lib/api";

export function CrearAsignacionForm({
  catalogo,
  onCreated,
  onCancel,
}: {
  catalogo: CatalogoAdmin;
  onCreated: () => void;
  onCancel: () => void;
}) {
  const asignacion = useSubmission();
  const docentes = catalogo.usuarios.filter(
    (u) => (u.activo ?? true) && (u.rol === "docente" || u.rol === "revisor"),
  );

  const [asigDocenteId, setAsigDocenteId] = useState<number | "">(
    docentes[0]?.id ?? "",
  );
  const [asigCursoId, setAsigCursoId] = useState<number | "">(
    catalogo.cursos[0]?.id ?? "",
  );
  const [asigSemestreId, setAsigSemestreId] = useState<number | "">(
    catalogo.semestres.find((s) => s.activo)?.id ??
      catalogo.semestres[0]?.id ??
      "",
  );
  const [asigSeccion, setAsigSeccion] = useState("A");



  const handleCrearAsignacion = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!asigDocenteId || !asigCursoId || !asigSemestreId) return;

    await asignacion.run(async () => {
      await apiCrearAsignacion({
        docente_id: Number(asigDocenteId),
        curso_id: Number(asigCursoId),
        semestre_id: Number(asigSemestreId),
        seccion: asigSeccion,
      });
      toast.success(
        "Carga lectiva asignada. La carpeta docente está disponible.",
      );
      onCreated();
    });
  };

  return (
    <AdminForm
      id="asignacion"
      state={asignacion}
      onSubmit={handleCrearAsignacion}
      className="space-y-4"
    >
      <p className="text-sm leading-6 text-text-secondary">
        Al guardar se crean la carpeta docente y sus ítems documentales.
      </p>
      <SelectField
        id="admin-asigDocenteId"
        aria-describedby="asignacion-feedback"
        label="Docente responsable"
        value={asigDocenteId}
        onChange={(v) => setAsigDocenteId(Number(v))}
        required
        options={docentes.map((d) => ({
          id: d.id,
          nombre: `${d.nombre} (${d.email})`,
        }))}
      />

      <SelectField
        id="admin-asigCursoId"
        aria-describedby="asignacion-feedback"
        label="Curso"
        value={asigCursoId}
        onChange={(v) => setAsigCursoId(Number(v))}
        required
        options={
          catalogo?.cursos.map((c) => ({
            id: c.id,
            nombre: `${c.codigo} — ${c.nombre} (Ciclo ${c.ciclo}°)`,
          })) ?? []
        }
      />

      <SelectField
        id="admin-asigSemestreId"
        aria-describedby="asignacion-feedback"
        label="Semestre académico"
        value={asigSemestreId}
        onChange={(v) => setAsigSemestreId(Number(v))}
        required
        options={
          catalogo?.semestres.map((s) => ({
            id: s.id,
            nombre: `${s.nombre}${s.activo ? " (Activo)" : ""}`,
          })) ?? []
        }
      />

      <div>
        <label
          htmlFor="admin-asigSeccion"
          className="mb-1 block text-sm font-medium text-text-secondary"
        >
          Sección
        </label>
        <input
          id="admin-asigSeccion"
          aria-describedby="asignacion-feedback"
          type="text"
          placeholder="Ej. A, B o Única"
          value={asigSeccion}
          onChange={(e) => setAsigSeccion(e.target.value)}
          required
          className={inputClass}
        />
      </div>

      <AdminCreateActions onCancel={onCancel}>Asignar y generar carpeta</AdminCreateActions>
    </AdminForm>
  );
}
