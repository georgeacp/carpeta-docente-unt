"use client";

import { CarpetaDetail } from "@/lib/api";
import { formatAcademicDeadline } from "@/lib/academic-dates";
import { DocumentoRevision } from "./documento-revision";

export function FolderObservations({ carpeta }: { carpeta: CarpetaDetail }) {
  const entregas = carpeta.ciclo.entregas.filter(
    (e) =>
      e.estado !== "pendiente" &&
      e.detalles.some((d) => d.dictamen === "observado"),
  );

  const antiguas = carpeta.secciones.flatMap((s) =>
    s.observaciones.map((o) => ({ ...o, titulo: s.plantilla.nombre })),
  );

  return (
    <section className="space-y-4" aria-label="Observaciones">
      <h2 className="text-lg font-semibold text-text-primary">
        Observaciones
      </h2>
      {!entregas.length && !antiguas.length && (
        <p className="text-text-secondary">No hay observaciones registradas.</p>
      )}
      {entregas.map((e) => (
        <article
          key={e.id}
          className="rounded-xl border border-card-border p-4"
        >
          <h3 className="font-medium text-text-primary">
            {e.hito} · Intento {e.numero}
          </h3>
          <p className="mt-1 text-sm text-text-secondary">
            {e.director_nombre} ·{" "}
            {e.dictaminada_en && formatAcademicDeadline(e.dictaminada_en)}
          </p>
          {e.detalles
            .filter((d) => d.dictamen === "observado")
            .map((d) => (
              <DocumentoRevision
                key={d.id}
                documento={d}
                entregaId={e.id}
                editable={false}
                onUpdated={() => {}}
              />
            ))}
        </article>
      ))}
      {antiguas.map((o) => (
        <article
          key={o.id}
          className="space-y-2 rounded-xl border border-card-border p-4 text-sm text-text-secondary"
        >
          <h3 className="font-medium text-text-primary">{o.titulo}</h3>
          <p>{o.texto}</p>
          <p>
            {o.revisor_nombre} · {formatAcademicDeadline(o.fecha)} ·{" "}
            {o.resuelta ? "Subsanada" : "Pendiente de subsanación"}
          </p>
        </article>
      ))}
    </section>
  );
}

export function FolderHistory({ carpeta }: { carpeta: CarpetaDetail }) {
  return (
    <section aria-label="Historial" className="space-y-4">
      <h2 className="text-lg font-semibold text-text-primary">
        Historial
      </h2>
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
