import type { CarpetaSummary } from "@/lib/api";

export function AvancePorCurso({ carpetas }: { carpetas: CarpetaSummary[] }) {
  const porCurso = new Map<number, { curso: CarpetaSummary["curso"]; total: number; cantidad: number }>();
  for (const { curso, metricas } of carpetas) {
    const grupo = porCurso.get(curso.id) ?? { curso, total: 0, cantidad: 0 };
    grupo.total += metricas.porcentaje_avance;
    grupo.cantidad += 1;
    porCurso.set(curso.id, grupo);
  }

  const avances = [...porCurso.values()]
    .map(({ curso, total, cantidad }) => ({ curso, promedio: total / cantidad }))
    .sort((a, b) => b.promedio - a.promedio || a.curso.nombre.localeCompare(b.curso.nombre, "es"));

  return (
    <section aria-labelledby="avance-por-curso" className="min-w-0 p-5">
      <h3 id="avance-por-curso" className="font-semibold text-text-primary">
        Avance por curso
      </h3>
      <p className="mt-1 text-sm text-text-secondary">Promedio de avance documental por carpeta.</p>
      <dl className="mt-4 space-y-3.5 text-sm">
        {avances.map(({ curso, promedio }) => (
          <div key={curso.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1.5">
            <dt className="text-text-primary">
              <span className="mr-2 text-xs font-medium text-text-secondary">{curso.codigo}</span>
              <span className="break-words">{curso.nombre}</span>
            </dt>
            <dd className="contents">
              <span className="font-medium tabular-nums text-text-primary">{Math.round(promedio)} %</span>
              <span aria-hidden="true" className="col-span-2 h-2 overflow-hidden rounded-full bg-background-gray-tertiary">
                <span className="block h-full rounded-full bg-(--button-primary-background)" style={{ width: `${promedio}%` }} />
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
