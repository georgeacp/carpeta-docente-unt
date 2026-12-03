"use client";

import { useRef, useState } from "react";
import { useI18n } from "@/context/i18n-context";
import { AdminForm } from "./admin-form";
import { useSubmission } from "@/hooks/use-submission";
import { Badge } from "@/components/tailgrids/core/badge";
import { Button } from "@/components/tailgrids/core/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/tailgrids/core/card";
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
  ProrrogaDialog,
  type ProrrogaHitoOption,
} from "@/components/carpetas/prorroga-dialog";
import {
  CarpetaSummary,
  CatalogoAdmin,
  apiActualizarAsignacion,
  apiCrearAsignacion,
  apiCrearProrrogaAdmin,
  apiEliminarAsignacion,
  apiFetchConfiguracion,
} from "@/lib/api";
import { toast } from "sonner";

const inputClass =
  "min-h-11 w-full rounded-lg border border-input-border bg-input-background px-3 py-2 text-base text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:text-sm";

export function Asignaciones({
  catalogo,
  onUpdated,
}: {
  catalogo: CatalogoAdmin;
  onUpdated: () => void;
}) {
  const { t } = useI18n();
  const asignacion = useSubmission();

  const [asigDocenteId, setAsigDocenteId] = useState<number | "">(
    catalogo.usuarios.find(
      (u) => u.activo && (u.rol === "docente" || u.rol === "revisor"),
    )?.id ?? "",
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

  const [editando, setEditando] = useState<CarpetaSummary | null>(null);
  const [anulando, setAnulando] = useState<CarpetaSummary | null>(null);
  const prorrogaRequest = useRef(0);
  const [prorrogaTarget, setProrrogaTarget] = useState<{
    carpeta: CarpetaSummary;
    hitos: ProrrogaHitoOption[];
  } | null>(null);

  const docentes = catalogo.usuarios.filter(
    (u) => (u.activo ?? true) && (u.rol === "docente" || u.rol === "revisor"),
  );

  const handleCrearAsignacion = async (e: React.FormEvent) => {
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
      onUpdated();
    });
  };

  const abrirProrroga = async (carpeta: CarpetaSummary) => {
    const solicitud = ++prorrogaRequest.current;
    try {
      const config = await apiFetchConfiguracion(
        carpeta.curso.id,
        carpeta.semestre.id,
      );
      if (solicitud !== prorrogaRequest.current) return;
      setProrrogaTarget({
        carpeta,
        hitos: config.hitos.map((h) => ({
          id: h.id,
          codigo: h.codigo,
          nombre: h.nombre,
          fecha_limite: h.fecha_limite,
        })),
      });
    } catch (error) {
      if (solicitud !== prorrogaRequest.current) return;
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudieron consultar los hitos del curso.",
      );
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="lg:col-span-4">
        <Card>
          <CardHeader className="mb-4">
            <div>
              <CardTitle>Nueva Asignación de Carga Lectiva</CardTitle>
              <CardDescription className="text-xs">
                Al guardar, el sistema crea automáticamente la Carpeta Docente y
                sus ítems documentales.
              </CardDescription>
            </div>
          </CardHeader>

          <AdminForm
            id="asignacion"
            state={asignacion}
            onSubmit={handleCrearAsignacion}
            className="space-y-4"
          >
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
                className={inputClass}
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
                className={inputClass}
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
                className={inputClass}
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

            <Button
              type="submit"
              variant="primary"
              size="md"
              className="min-h-11 w-full"
            >
              Asignar y generar carpeta
            </Button>
          </AdminForm>
        </Card>
      </div>

      <div className="lg:col-span-8">
        <Card>
          <CardHeader className="mb-4">
            <CardTitle>
              Carpetas Generadas por Carga Lectiva (
              {catalogo?.asignaciones.length || 0})
            </CardTitle>
          </CardHeader>

          <TableRoot>
            <TableHeader>
              <TableRow>
                <TableHead>Semestre</TableHead>
                <TableHead>Curso y Sección</TableHead>
                <TableHead>Docente Asignado</TableHead>
                <TableHead className="text-center">
                  Ítems documentales
                </TableHead>
                <TableHead className="text-right">Avance</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!catalogo.asignaciones.length && (
                <TableRow>
                  <TableCell colSpan={6}>{t("modules.emptyCatalog")}</TableCell>
                </TableRow>
              )}
              {catalogo?.asignaciones.map((a) => {
                const tieneEvidencia =
                  a.metricas.completadas_obligatorias > 0 ||
                  a.metricas.entregadas > 0 ||
                  a.metricas.aprobadas > 0 ||
                  a.metricas.observadas > 0 ||
                  (a.seguimiento?.entregas_presentadas ?? 0) > 0;
                return (
                  <TableRow key={a.id}>
                    <TableCell>
                      <Badge color="primary" size="sm">
                        {a.semestre.nombre}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="font-semibold text-text-primary">
                        {a.curso.codigo} · {a.curso.nombre}
                      </div>
                      <div className="text-xs text-text-tertiary">
                        Sección {a.seccion} · Ciclo {a.curso.ciclo}°
                      </div>
                    </TableCell>
                    <TableCell className="text-text-primary">
                      {a.docente.nombre}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge color="gray" size="sm">
                        {a.metricas.total_secciones} ítems documentales
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-text-primary">
                      {a.metricas.porcentaje_avance}%
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        <Button
                          size="xs"
                          appearance="outline"
                          className="min-h-11"
                          isDisabled={a.bloqueada}
                          onPress={() => setEditando({ ...a })}
                        >
                          Editar
                        </Button>
                        <Button
                          size="xs"
                          appearance="outline"
                          className="min-h-11"
                          isDisabled={a.estado_ciclo === "aprobada"}
                          onPress={() => void abrirProrroga(a)}
                        >
                          Prórroga
                        </Button>
                        <Button
                          size="xs"
                          variant="danger"
                          appearance="outline"
                          className="min-h-11"
                          isDisabled={a.bloqueada || tieneEvidencia}
                          onPress={() => setAnulando({ ...a })}
                        >
                          Anular
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </TableRoot>
        </Card>
      </div>

      <Dialog
        isOpen={editando !== null}
        onOpenChange={(open) => {
          if (!open) setEditando(null);
        }}
      >
        {editando && (
          <EditAsignacionDialog
            key={editando.asignacion_id}
            item={editando}
            docentes={docentes.filter((d) => d.escuela === editando.curso.escuela)}
            onClose={() => setEditando(null)}
            onSaved={() => {
              setEditando((actual) => actual === editando ? null : actual);
              onUpdated();
            }}
          />
        )}
      </Dialog>

      <Dialog
        isOpen={anulando !== null}
        onOpenChange={(open) => {
          if (!open) setAnulando(null);
        }}
      >
        {anulando && (
          <DeleteAsignacionDialog
            key={anulando.asignacion_id}
            item={anulando}
            onClose={() => setAnulando(null)}
            onDeleted={() => {
              setAnulando((actual) => actual === anulando ? null : actual);
              onUpdated();
            }}
          />
        )}
      </Dialog>

      <ProrrogaDialog
        isOpen={prorrogaTarget !== null}
        onOpenChange={(open) => {
          if (!open) setProrrogaTarget(null);
        }}
        title={
          prorrogaTarget
            ? `Prórroga individual · ${prorrogaTarget.carpeta.curso.codigo} (${prorrogaTarget.carpeta.docente.nombre})`
            : "Prórroga individual"
        }
        subtitle="Esta ampliación aplica únicamente a esta carpeta y queda registrada en su historial."
        hitos={prorrogaTarget?.hitos ?? []}
        onSubmit={async ({ hitoId, hitoCodigo, fechaLimiteNueva, motivo }) => {
          if (!prorrogaTarget) return;
          await apiCrearProrrogaAdmin({
            hito_id: hitoId ?? undefined,
            curso_id: prorrogaTarget.carpeta.curso.id,
            semestre_id: prorrogaTarget.carpeta.semestre.id,
            hito_codigo: hitoCodigo,
            carpeta_id: prorrogaTarget.carpeta.id,
            fecha_limite_nueva: fechaLimiteNueva,
            motivo,
          });
          toast.success("Prórroga individual registrada.");
          onUpdated();
        }}
      />
    </div>
  );
}

function EditAsignacionDialog({
  item,
  docentes,
  onClose,
  onSaved,
}: {
  item: CarpetaSummary;
  docentes: CatalogoAdmin["usuarios"];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [docenteId, setDocenteId] = useState(item.docente.id);
  const [seccion, setSeccion] = useState(item.seccion);
  const state = useSubmission();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await state.run(async () => {
      await apiActualizarAsignacion(item.asignacion_id, {
        docente_id: Number(docenteId),
        seccion,
      });
      toast.success("Asignación actualizada.");
      onSaved();
    });
  };

  return (
    <>
      <DialogTitle>
        Editar asignación · {item.curso.codigo} ({item.semestre.nombre})
      </DialogTitle>
      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="edit-asig-docente" className="mb-1 block text-sm font-medium text-text-secondary">
            Docente responsable
          </label>
          <select
            id="edit-asig-docente"
            value={docenteId}
            onChange={(e) => setDocenteId(Number(e.target.value))}
            required
            className={inputClass}
          >
            {docentes.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nombre} ({d.email})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="edit-asig-seccion" className="mb-1 block text-sm font-medium text-text-secondary">
            Sección
          </label>
          <input
            id="edit-asig-seccion"
            type="text"
            required
            value={seccion}
            onChange={(e) => setSeccion(e.target.value)}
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

function DeleteAsignacionDialog({
  item,
  onClose,
  onDeleted,
}: {
  item: CarpetaSummary;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const state = useSubmission();

  const confirmar = async () => {
    await state.run(async () => {
      await apiEliminarAsignacion(item.asignacion_id);
      toast.success("Asignación anulada.");
      onDeleted();
    });
  };

  return (
    <>
      <DialogTitle>Anular asignación</DialogTitle>
      <p className="mt-2 text-sm text-text-secondary">
        Se eliminará la asignación de {item.docente.nombre} para {item.curso.codigo} (Sección {item.seccion}, {item.semestre.nombre}) y su carpeta vacía. Esta acción no se puede deshacer.
      </p>
      {state.error && (
        <p role="alert" className="mt-3 text-sm text-badge-warning-text">
          {state.error}
        </p>
      )}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" className="min-h-11" isDisabled={state.pending} onPress={onClose}>
          Cancelar
        </Button>
        <Button type="button" variant="danger" className="min-h-11" isDisabled={state.pending} onPress={() => void confirmar()}>
          {state.pending ? "Anulando…" : "Confirmar anulación"}
        </Button>
      </div>
    </>
  );
}
