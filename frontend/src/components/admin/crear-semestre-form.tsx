"use client";

import { useState, type FormEvent } from "react";
import { useSubmission } from "@/hooks/use-submission";
import { toast } from "sonner";
import { AdminCreateActions, AdminForm, adminInputClass as inputClass } from "./admin-form";
import {
  academicDeadline,
  addMonthsIso,
  formatAcademicDeadline,
  suggestSemesterName,
  todayLimaIso,
  validateSemester,
} from "@/lib/academic-dates";
import { apiCrearSemestre } from "@/lib/api";

export function CrearSemestreForm({
  onCreated,
  onCancel,
}: {
  onCreated: () => void;
  onCancel: () => void;
}) {
  const semestre = useSubmission();
  const [inicioInicial] = useState(() => todayLimaIso());
  const [semNombre, setSemNombre] = useState(() => suggestSemesterName(inicioInicial) || "2027-I");
  const [semInicio, setSemInicio] = useState(inicioInicial);
  const [semFin, setSemFin] = useState(() => addMonthsIso(inicioInicial, 4));
  const [semLimiteFecha, setSemLimiteFecha] = useState("");
  const [limiteManual, setLimiteManual] = useState(false);
  const [semLimiteHora, setSemLimiteHora] = useState("23:59");
  const semLimite = semLimiteFecha || semFin;

  const handleInicioChange = (nuevoInicio: string) => {
    setSemInicio(nuevoInicio);
    const nuevoFin = addMonthsIso(nuevoInicio, 4);
    if (nuevoFin) {
      setSemFin(nuevoFin);
      if (!limiteManual || (semLimiteFecha && semLimiteFecha < nuevoFin)) {
        setSemLimiteFecha("");
        setLimiteManual(false);
      }
    }
  };

  const handleFinChange = (nuevoFin: string) => {
    setSemFin(nuevoFin);
    if (semLimiteFecha && semLimiteFecha < nuevoFin) {
      setSemLimiteFecha("");
      setLimiteManual(false);
    }
  };


  const handleCrearSemestre = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    await semestre.run(async () => {
      validateSemester(semInicio, semFin, semLimite);
      await apiCrearSemestre({
        nombre: semNombre,
        inicio: semInicio,
        fin: semFin,
        fecha_limite: academicDeadline(semLimite, semLimiteHora),
        activo: true,
      });
      toast.success(`Semestre ${semNombre} aperturado exitosamente.`);
      onCreated();
    });
  };

  return (
    <AdminForm
      id="semestre"
      state={semestre}
      onSubmit={handleCrearSemestre}
      className="space-y-4"
    >
      <div>
        <label
          htmlFor="admin-semNombre"
          className="mb-1 block text-sm font-medium text-text-secondary"
        >
          Denominación
        </label>
        <input
          id="admin-semNombre"
          aria-describedby="semestre-feedback"
          type="text"
          placeholder="Ej. 2027-I"
          value={semNombre}
          onChange={(e) => setSemNombre(e.target.value)}
          required
          className={inputClass}
        />
      </div>
      <div>
        <label
          htmlFor="admin-semInicio"
          className="mb-1 block text-sm font-medium text-text-secondary"
        >
          Fecha de inicio
        </label>
        <input
          id="admin-semInicio"
          aria-describedby="semestre-feedback"
          type="date"
          value={semInicio}
          onChange={(e) => handleInicioChange(e.target.value)}
          required
          className={inputClass}
        />
      </div>
      <div>
        <label
          htmlFor="admin-semFin"
          className="mb-1 block text-sm font-medium text-text-secondary"
        >
          Fecha de término
        </label>
        <input
          id="admin-semFin"
          aria-describedby="semester-end-help semestre-feedback"
          type="date"
          value={semFin}
          min={semInicio}
          onChange={(e) => handleFinChange(e.target.value)}
          required
          className={inputClass}
        />
        <p id="semester-end-help" className="mt-1 text-xs text-text-tertiary">
          Se calcula automáticamente a 4 meses desde el inicio; puedes ajustarla manualmente.
        </p>
      </div>
      <div>
        <label
          htmlFor="semester-deadline-date"
          className="mb-1 block text-sm font-medium text-text-secondary"
        >
          Fecha límite de cierre (hora de Perú)
        </label>
        <input
          id="semester-deadline-date"
          type="date"
          required
          min={semFin}
          value={semLimite}
          onChange={(event) => {
            setSemLimiteFecha(event.target.value);
            setLimiteManual(Boolean(event.target.value));
          }}
          aria-describedby="semester-deadline-help semestre-feedback"
          className={inputClass}
        />
      </div>
      <div>
        <label
          htmlFor="semester-deadline-time"
          className="mb-1 block text-sm font-medium text-text-secondary"
        >
          Hora límite (hora de Perú)
        </label>
        <input
          id="semester-deadline-time"
          type="time"
          required
          value={semLimiteHora}
          onChange={(event) => setSemLimiteHora(event.target.value)}
          aria-describedby="semester-deadline-help semestre-feedback"
          className={inputClass}
        />
      </div>
      <p
        id="semester-deadline-help"
        className="text-sm text-text-secondary"
      >
        America/Lima (UTC−05). Se sugiere el día de término a las 23:59;
        puedes cambiarlo.
      </p>
      <div
        role="status"
        className="space-y-2 text-sm text-text-secondary"
      >
        <p>
          Plazo de cierre:{" "}
          {semLimite && semLimiteHora
            ? formatAcademicDeadline(
                academicDeadline(semLimite, semLimiteHora),
              )
            : "Completa fecha y hora"}{" "}
          (hora de Perú).
        </p>
        <p>
          Al activar este semestre se desactivará el semestre vigente.
        </p>
      </div>
      <AdminCreateActions onCancel={onCancel}>Crear y activar semestre</AdminCreateActions>
    </AdminForm>
  );
}
