import { BarChart2, CheckCircle1, ClockThree, Eye } from "@tailgrids/icons";
import { Card } from "@/components/tailgrids/core/card";
import { Skeleton } from "@/components/tailgrids/core/skeleton";
import type { calcularResumenMetricas } from "./resumen-metricas";

interface IndicadoresSemestreProps {
  resumen?: ReturnType<typeof calcularResumenMetricas>;
  cargando: boolean;
}

export function IndicadoresSemestre({ resumen, cargando }: IndicadoresSemestreProps) {
  const avance = resumen?.avancePromedio;
  const cursosPorRevisar = resumen?.cursosPorRevisar ?? 0;
  const cursosConVencimientos = resumen?.cursosConVencimientos ?? 0;
  const observadas = resumen?.observadas ?? 0;
  const indicadores = [
    {
      nombre: "Por revisar",
      icono: Eye,
      valor: resumen?.pendientes,
      color: "bg-badge-primary-background text-badge-primary-text",
      detalle: resumen && (cursosPorRevisar > 0
        ? `En ${cursosPorRevisar} ${cursosPorRevisar === 1 ? "curso" : "cursos"}`
        : "Sin entregas pendientes"),
    },
    {
      nombre: "Hitos vencidos",
      icono: ClockThree,
      valor: resumen?.vencidos,
      color: "bg-badge-warning-background text-badge-warning-text",
      detalle: cursosConVencimientos > 0 ? `En ${cursosConVencimientos} ${cursosConVencimientos === 1 ? "curso" : "cursos"}` : undefined,
    },
    {
      nombre: "Avance promedio",
      icono: BarChart2,
      valor: avance == null ? undefined : `${avance} %`,
      color: "bg-badge-purple-background text-badge-purple-text",
      detalle: resumen && "Por carpeta",
    },
    {
      nombre: "Aprobadas",
      icono: CheckCircle1,
      valor: resumen?.aprobadas,
      color: "bg-badge-success-background text-badge-success-text",
      escala: resumen && `de ${resumen.totalCarpetas}`,
      detalle: observadas > 0 ? `${observadas} ${observadas === 1 ? "observada" : "observadas"}` : undefined,
    },
  ];

  return (
    <section aria-label="Indicadores del semestre" aria-busy={cargando} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {indicadores.map(({ nombre, icono: Icono, valor, color, detalle, escala }) => (
        <Card key={nombre} className="min-w-0 p-3.5 sm:p-5">
          <div className={`grid size-8 place-items-center rounded-lg ${color}`} aria-hidden="true">
            <Icono size={17} focusable="false" />
          </div>
          <dl className="mt-4 grid grid-cols-1 items-baseline gap-x-2 gap-y-0.5 xl:grid-cols-[1fr_auto]">
            <dt className="row-start-2 text-xs leading-5 text-text-secondary sm:text-sm">{nombre}</dt>
            <dd className="col-span-full row-start-1 flex flex-wrap items-baseline gap-x-1.5">
              {cargando ? (
                <Skeleton aria-hidden="true" className="h-8 w-10 rounded-md bg-card-border motion-reduce:animate-none" />
              ) : (
                <>
                  <span className="text-2xl leading-8 font-semibold tracking-tight tabular-nums text-text-primary">{valor ?? "—"}</span>
                  {escala && <span className="text-xs tabular-nums text-text-secondary">{escala}</span>}
                </>
              )}
            </dd>
            {cargando ? (
              <dd aria-hidden="true" className="flex h-5 items-center">
                <Skeleton className="h-2.5 w-14 rounded-sm bg-card-border motion-reduce:animate-none" />
              </dd>
            ) : detalle && <dd className="text-xs leading-5 text-text-secondary">{detalle}</dd>}
          </dl>
        </Card>
      ))}
    </section>
  );
}
