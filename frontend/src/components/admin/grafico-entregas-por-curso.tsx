import { Card } from "@/components/tailgrids/core/card";
import type { CarpetaSummary } from "@/lib/api";

interface SerieEntregas {
  nombre: string;
  color: string;
}

interface GraficoEntregasPorCursoProps {
  id: string;
  titulo: string;
  series: readonly [SerieEntregas, SerieEntregas];
  cursos: { curso: CarpetaSummary["curso"]; valores: [number, number] }[];
  mensajeVacio: string;
}

export function GraficoEntregasPorCurso({ id, titulo, series, cursos, mensajeVacio }: GraficoEntregasPorCursoProps) {
  const ordenados = [...cursos].sort((a, b) =>
    b.valores[1] - a.valores[1] || b.valores[0] - a.valores[0] || a.curso.nombre.localeCompare(b.curso.nombre, "es"),
  );
  const maximo = cursos.reduce((max, { valores }) => Math.max(max, ...valores), 0);

  return (
    <section aria-labelledby={id} className="min-w-0">
      <Card className="@container h-full">
        <h3 id={id} className="font-semibold text-text-primary">{titulo}</h3>
        {maximo > 0 ? (
          <>
            <ul aria-hidden="true" className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-text-secondary">
              {series.map(({ nombre, color }) => (
                <li key={nombre} className="flex items-center gap-2">
                  <span className={`size-2.5 shrink-0 rounded-full ${color}`} />
                  {nombre}
                </li>
              ))}
            </ul>
            <ul className="mt-2 divide-y divide-card-border text-sm">
              {ordenados.map(({ curso, valores }) => (
                <li key={curso.id} className="grid items-center gap-2 py-3 @lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @lg:gap-6">
                  <div className="min-w-0 text-text-primary">
                    <span className="mr-2 text-xs font-medium text-text-secondary">{curso.codigo}</span>
                    <span className="break-words">{curso.nombre}</span>
                  </div>
                  <dl
                    className="grid items-center gap-x-3 gap-y-0.5"
                    style={{ gridTemplateColumns: `minmax(0,1fr) ${Math.max(3, String(maximo).length)}ch` }}
                  >
                    {series.map(({ nombre, color }, index) => (
                      <div key={nombre} className="contents">
                        <dt className="sr-only">{nombre}</dt>
                        <dd className="contents">
                          <span aria-hidden="true" className="h-2 rounded-full bg-background-gray-tertiary">
                            <span className={`block h-full rounded-full ${color}`} style={{ width: `${(valores[index] / maximo) * 100}%` }} />
                          </span>
                          <span className="text-right font-medium tabular-nums text-text-primary">{valores[index]}</span>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-2 text-sm text-text-secondary">{mensajeVacio}</p>
        )}
      </Card>
    </section>
  );
}
