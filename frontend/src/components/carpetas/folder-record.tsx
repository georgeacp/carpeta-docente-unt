"use client";

import { CarpetaDetail } from "@/lib/api";
import { formatAcademicDeadline } from "@/lib/academic-dates";
import {
  getObservacionesPendientesYSubsanadas,
  MENSAJE_SIN_COMENTARIO,
  type CarpetaObservacion,
} from "@/lib/folder-observations";
import { Badge } from "@/components/tailgrids/core/badge";
import { Button } from "@/components/tailgrids/core/button";
import { AccionesDocumento } from "./visor-documento";

function ObservationEntry({
  obs,
  onOpenSeccion,
}: {
  obs: CarpetaObservacion;
  onOpenSeccion?: (seccionId: number) => void;
}) {
  const metadata = [
    obs.hito && obs.intento !== undefined
      ? `${obs.hito} · Intento ${obs.intento}`
      : obs.hito,
    obs.version !== undefined ? `Versión v${obs.version}` : null,
    obs.autor,
    obs.fecha ? formatAcademicDeadline(obs.fecha) : null,
    obs.subsanadaEnEntregaId
      ? `Subsanada en entrega #${obs.subsanadaEnEntregaId}`
      : null,
  ].filter(Boolean);

  return (
    <article className="space-y-3 rounded-xl border border-card-border bg-card-background p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-medium text-text-primary">
              {obs.seccionNombre}
            </h4>
            <Badge color={obs.resuelta ? "blue" : "warning"} size="sm">
              {obs.resuelta ? "Subsanada" : "Pendiente"}
            </Badge>
          </div>
          {metadata.length > 0 && (
            <p className="text-xs text-text-secondary">
              {metadata.join(" · ")}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {obs.documentoId && (
            <AccionesDocumento
              nombre={obs.documentoNombre ?? obs.seccionNombre}
              origen={{ tipo: "documento", id: obs.documentoId }}
              compact
            />
          )}
          {onOpenSeccion && (
            <Button
              size="xs"
              appearance="outline"
              className="min-h-10"
              onPress={() => onOpenSeccion(obs.seccionId)}
            >
              Abrir documento
            </Button>
          )}
        </div>
      </div>

      <p className="whitespace-pre-wrap break-words text-sm text-text-primary">
        {obs.texto ?? MENSAJE_SIN_COMENTARIO}
      </p>
    </article>
  );
}

export function FolderObservations({
  carpeta,
  onOpenSeccion,
}: {
  carpeta: CarpetaDetail;
  onOpenSeccion?: (seccionId: number) => void;
}) {
  const { pendientes, subsanadas } =
    getObservacionesPendientesYSubsanadas(carpeta);

  return (
    <section className="space-y-6" aria-label="Observaciones">
      <h2 className="text-lg font-semibold text-text-primary">
        Observaciones
      </h2>

      {!pendientes.length && !subsanadas.length ? (
        <p className="text-sm text-text-secondary">
          No hay observaciones registradas.
        </p>
      ) : (
        <>
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-text-primary">
              Correcciones pendientes ({pendientes.length})
            </h3>
            {pendientes.length ? (
              <div className="space-y-3">
                {pendientes.map((obs) => (
                  <ObservationEntry
                    key={obs.key}
                    obs={obs}
                    onOpenSeccion={onOpenSeccion}
                  />
                ))}
              </div>
            ) : (
              <p className="text-sm text-text-secondary">
                No tiene observaciones pendientes de corrección.
              </p>
            )}
          </div>

          {subsanadas.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-text-secondary">
                Observaciones subsanadas ({subsanadas.length})
              </h3>
              <div className="space-y-3">
                {subsanadas.map((obs) => (
                  <ObservationEntry
                    key={obs.key}
                    obs={obs}
                    onOpenSeccion={onOpenSeccion}
                  />
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export function FolderHistory({ carpeta }: { carpeta: CarpetaDetail }) {
  return (
    <section aria-label="Historial" className="space-y-4">
      <h2 className="text-lg font-semibold text-text-primary">Historial</h2>
      {!carpeta.historial.length && (
        <p className="text-text-secondary">No hay acciones registradas.</p>
      )}
      <ol className="divide-y divide-card-border">
        {carpeta.historial.map((h) => (
          <li key={h.id} className="space-y-2 py-4">
            <p className="text-sm text-text-tertiary">
              {formatAcademicDeadline(h.fecha)} · {h.usuario_nombre}
            </p>
            <p className="text-sm text-text-primary">{h.detalle}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
