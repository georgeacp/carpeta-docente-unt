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
  apiActualizarSemestre,
  apiCrearSemestre,
} from "@/lib/api";
import { toast } from "sonner";
import {
  academicDeadline,
  addMonthsIso,
  extractLimaDateAndTime,
  formatAcademicDeadline,
  suggestSemesterName,
  todayLimaIso,
  validateSemester,
} from "@/lib/academic-dates";

const inputClass =
  "min-h-11 w-full rounded-lg border border-input-border bg-input-background px-3 py-2 text-base text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:text-sm";

type SemestreItem = CatalogoAdmin["semestres"][number];

export function Semestres({
  catalogo,
  onUpdated,
}: {
  catalogo: CatalogoAdmin;
  onUpdated: () => void;
}) {
  const { t } = useI18n();
  const semestre = useSubmission();
  const [inicioInicial] = useState(() => todayLimaIso());
  const [semNombre, setSemNombre] = useState(() => suggestSemesterName(inicioInicial) || "2027-I");
  const [semInicio, setSemInicio] = useState(inicioInicial);
  const [semFin, setSemFin] = useState(() => addMonthsIso(inicioInicial, 4));
  const [semLimiteFecha, setSemLimiteFecha] = useState("");
  const [limiteManual, setLimiteManual] = useState(false);
  const [semLimiteHora, setSemLimiteHora] = useState("23:59");
  const [editando, setEditando] = useState<SemestreItem | null>(null);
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

  const handleCrearSemestre = async (e: React.FormEvent) => {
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
      onUpdated();
    });
  };

  const activarRapido = async (item: SemestreItem) => {
    try {
      await apiActualizarSemestre(item.id, {
        nombre: item.nombre,
        inicio: item.inicio,
        fin: item.fin,
        fecha_limite: item.fecha_limite,
        activo: true,
      });
      toast.success(`Semestre ${item.nombre} activado.`);
      onUpdated();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "No se pudo activar el semestre.",
      );
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 2xl:grid-cols-12">
      <div className="2xl:col-span-5">
        <Card>
          <CardHeader className="mb-4">
            <CardTitle>Abrir semestre académico</CardTitle>
          </CardHeader>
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
                Denominación (Ej. 2027-I)
              </label>
              <input
                id="admin-semNombre"
                aria-describedby="semestre-feedback"
                type="text"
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
                Fecha de Inicio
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
                Fecha de Término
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
            <Button
              type="submit"
              variant="primary"
              size="md"
              className="min-h-11 w-full"
            >
              Crear y Activar Semestre
            </Button>
          </AdminForm>
        </Card>
      </div>

      <div className="2xl:col-span-7">
        <Card>
          <CardHeader className="mb-4">
            <CardTitle>Semestres registrados</CardTitle>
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
                <TableRow>
                  <TableCell colSpan={6}>{t("modules.emptyCatalog")}</TableCell>
                </TableRow>
              )}
              {catalogo?.semestres.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-semibold text-text-primary">
                    {s.nombre}
                  </TableCell>
                  <TableCell>{s.inicio}</TableCell>
                  <TableCell>{s.fin}</TableCell>
                  <TableCell>
                    {formatAcademicDeadline(s.fecha_limite) + " (Perú)"}
                  </TableCell>
                  <TableCell>
                    <Badge color={s.activo ? "success" : "gray"} size="sm">
                      {s.activo ? "VIGENTE" : "CERRADO"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-2">
                      <Button
                        size="xs"
                        appearance="outline"
                        className="min-h-11"
                        onPress={() => setEditando(s)}
                      >
                        Editar
                      </Button>
                      {!s.activo && (
                        <Button
                          size="xs"
                          variant="primary"
                          appearance="outline"
                          className="min-h-11"
                          onPress={() => void activarRapido(s)}
                        >
                          Activar
                        </Button>
                      )}
                    </div>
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
    </div>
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
        fecha_limite: academicDeadline(limiteFecha, limiteHora),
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
