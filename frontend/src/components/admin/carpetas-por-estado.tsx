import type { CarpetaSummary } from "@/lib/api";

const estados = [
  { id: "en_progreso", nombre: "En elaboración", color: "var(--text-tertiary)" },
  { id: "completa_en_revision", nombre: "En revisión", color: "var(--badge-primary-icon-color)" },
  { id: "observada", nombre: "Observadas", color: "var(--badge-warning-icon-color)" },
  { id: "aprobada", nombre: "Aprobadas", color: "var(--badge-success-icon-color)" },
] as const;

export function CarpetasPorEstado({ carpetas }: { carpetas: CarpetaSummary[] }) {
  const cantidades = { en_progreso: 0, completa_en_revision: 0, observada: 0, aprobada: 0 };
  for (const { metricas } of carpetas) {
    // El vencimiento no es un estado del ciclo. Los registros antiguos lo usaban para carpetas en elaboración.
    const estado = metricas.estado_global === "vencida" ? "en_progreso" : metricas.estado_global;
    cantidades[estado] += 1;
  }

  const sectores: string[] = [];
  let acumulado = 0;
  for (const { id, color } of estados) {
    const inicio = (acumulado / carpetas.length) * 100;
    acumulado += cantidades[id];
    const fin = (acumulado / carpetas.length) * 100;
    sectores.push(`${color} ${inicio}% ${fin}%`);
  }

  return (
    <section aria-labelledby="carpetas-por-estado" className="min-w-0 space-y-4 p-5">
      <h3 id="carpetas-por-estado" className="font-semibold text-text-primary">
        Carpetas por estado
      </h3>
      <div className="flex flex-col items-center gap-5 sm:flex-row">
        <dl
          className="grid size-36 shrink-0 place-items-center rounded-full p-4"
          style={{ backgroundImage: `conic-gradient(${sectores.join(", ")})` }}
        >
          <div className="flex size-full flex-col-reverse items-center justify-center rounded-full bg-card-background">
            <dt className="text-xs text-text-secondary">Total de carpetas</dt>
            <dd className="text-3xl leading-none font-semibold tabular-nums text-text-primary">{carpetas.length}</dd>
          </div>
        </dl>
        <dl className="w-full min-w-0 space-y-2.5 text-sm">
          {estados.map(({ id, nombre, color }) => (
            <div key={id} className="flex items-center justify-between gap-2.5">
              <dt className="flex items-center gap-2 text-text-secondary">
                <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                {nombre}
              </dt>
              <dd className="font-medium tabular-nums text-text-primary">{cantidades[id]}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
