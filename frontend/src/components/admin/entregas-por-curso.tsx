import { GraficoEntregasPorCurso } from "./grafico-entregas-por-curso";
import type { EntregasCurso } from "./resumen-metricas";

export function EntregasPorCurso({ cursos }: { cursos: EntregasCurso[] }) {
  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-2">
      <GraficoEntregasPorCurso
        id="entregas-por-curso"
        titulo="Entregas pendientes y vencidas por curso"
        series={[
          { nombre: "Pendientes de revisión", color: "bg-(--badge-primary-icon-color)" },
          { nombre: "Hitos vencidos sin presentación", color: "bg-(--badge-warning-icon-color)" },
        ]}
        cursos={cursos.map(({ curso, pendientes, vencidos }) => ({ curso, valores: [pendientes, vencidos] }))}
        mensajeVacio="En este semestre no hay entregas pendientes de revisión ni hitos vencidos sin presentación."
      />
      <GraficoEntregasPorCurso
        id="puntualidad-entregas-por-curso"
        titulo="Entregas a tiempo y tardías por curso"
        series={[
          { nombre: "A tiempo", color: "bg-(--badge-success-icon-color)" },
          { nombre: "Tardías", color: "bg-(--badge-warning-icon-color)" },
        ]}
        cursos={cursos.map(({ curso, aTiempo, tardias }) => ({ curso, valores: [aTiempo, tardias] }))}
        mensajeVacio="En este semestre aún no hay entregas presentadas."
      />
    </div>
  );
}
