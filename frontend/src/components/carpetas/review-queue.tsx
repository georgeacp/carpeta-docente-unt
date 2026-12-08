import Link from "@/components/common/guarded-link";
import { Badge } from "@/components/tailgrids/core/badge";
import { formatAcademicDeadline } from "@/lib/academic-dates";
import type { CarpetaSummary } from "@/lib/api";

export function ReviewQueue({ carpetas }: { carpetas: CarpetaSummary[] }) {
  return (
    <ol className="divide-y divide-card-border">
      {carpetas.map((carpeta) => {
        const entrega = carpeta.entrega_pendiente;
        const reenviada = entrega ? entrega.numero > 1 : carpeta.estado_ciclo === "reenviada";
        const faltaDictamen = entrega && entrega.documentos_total > 0 &&
          entrega.documentos_evaluados === entrega.documentos_total;

        return (
          <li key={carpeta.id} className="grid min-w-0 gap-4 px-4 py-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center">
            <div className="min-w-0 space-y-1 wrap-anywhere">
              <h3 className="text-sm font-semibold text-text-primary">{carpeta.curso.nombre}</h3>
              <p className="text-xs text-text-secondary">
                {carpeta.curso.codigo} · Sección {carpeta.seccion} · {carpeta.semestre.nombre}
              </p>
              <p className="text-sm text-text-secondary">{carpeta.docente.nombre}</p>
            </div>

            <div className="min-w-0 space-y-1 wrap-anywhere">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p className="text-sm font-medium text-text-primary">{entrega?.hito ?? "Entrega pendiente"}</p>
                {reenviada && <Badge color="primary" size="sm">Reenvío</Badge>}
              </div>
              {entrega && (
                <p className="text-xs text-text-secondary">
                  <time dateTime={entrega.enviada_en}>{formatAcademicDeadline(entrega.enviada_en)}</time>
                  {" · "}
                  {entrega.dias_en_espera === 0 ? "Menos de 1 día en espera" :
                    `${entrega.dias_en_espera} ${entrega.dias_en_espera === 1 ? "día" : "días"} en espera`}
                </p>
              )}
            </div>

            {entrega && (
              <div className="space-y-1">
                <p className="text-sm text-text-secondary tabular-nums">
                  {entrega.documentos_evaluados}/{entrega.documentos_total} documentos evaluados
                </p>
                {faltaDictamen && (
                  <p className="text-sm font-medium text-badge-warning-text">Falta concluir el dictamen</p>
                )}
              </div>
            )}

            <Link
              href={`/revisor/carpeta/${carpeta.id}`}
              aria-label={`Revisar entrega de ${carpeta.curso.nombre}, sección ${carpeta.seccion}, ${carpeta.docente.nombre}`}
              className="inline-flex min-h-11 w-fit items-center rounded-lg px-3 text-sm font-medium text-brand-600 hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-brand-500 lg:col-start-4"
            >
              Revisar entrega
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
