"use client";

import { useState, type FormEvent } from "react";
import { useSubmission } from "@/hooks/use-submission";
import { toast } from "sonner";
import { AdminCreateActions, AdminForm, adminInputClass as inputClass } from "./admin-form";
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
      <div>
        <label
          htmlFor="admin-asigDocenteId"
          className="mb-1 block text-sm font-medium text-text-secondary"
        >
          Docente
        </label>
        <select
          id="admin-asigDocenteId"
          aria-describedby="asignacion-feedback"
          value={asigDocenteId}
          onChange={(e) => setAsigDocenteId(Number(e.target.value))}
          required
          className={inputClass + " pr-9"}
        >
          {docentes.map((d) => (
            <option key={d.id} value={d.id}>
              {d.nombre} ({d.email})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="admin-asigCursoId"
          className="mb-1 block text-sm font-medium text-text-secondary"
        >
          Curso / Asignatura
        </label>
        <select
          id="admin-asigCursoId"
          aria-describedby="asignacion-feedback"
          value={asigCursoId}
          onChange={(e) => setAsigCursoId(Number(e.target.value))}
          required
          className={inputClass + " pr-9"}
        >
          {catalogo?.cursos.map((c) => (
            <option key={c.id} value={c.id}>
              {c.codigo} — {c.nombre} (Ciclo {c.ciclo}°)
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="admin-asigSemestreId"
          className="mb-1 block text-sm font-medium text-text-secondary"
        >
          Semestre Académico
        </label>
        <select
          id="admin-asigSemestreId"
          aria-describedby="asignacion-feedback"
          value={asigSemestreId}
          onChange={(e) => setAsigSemestreId(Number(e.target.value))}
          required
          className={inputClass + " pr-9"}
        >
          {catalogo?.semestres.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nombre} {s.activo ? "(Activo)" : ""}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="admin-asigSeccion"
          className="mb-1 block text-sm font-medium text-text-secondary"
        >
          Sección (Ej. A, B, Única)
        </label>
        <input
          id="admin-asigSeccion"
          aria-describedby="asignacion-feedback"
          type="text"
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
