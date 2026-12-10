import type { CarpetaSummary } from "@/lib/api";

export interface EntregasCurso {
  curso: CarpetaSummary["curso"];
  pendientes: number;
  vencidos: number;
  aTiempo: number;
  tardias: number;
}

export function calcularResumenMetricas(carpetas: CarpetaSummary[]) {
  const porCurso = new Map<number, EntregasCurso>();
  let avance = 0;
  let aprobadas = 0;
  let observadas = 0;

  for (const { curso, seguimiento, estado_ciclo, metricas } of carpetas) {
    const grupo = porCurso.get(curso.id) ?? { curso, pendientes: 0, vencidos: 0, aTiempo: 0, tardias: 0 };
    const pendiente = seguimiento?.pendiente_revision ?? ["enviada", "reenviada"].includes(estado_ciclo);
    const tardias = seguimiento?.entregas_tardias ?? 0;
    grupo.pendientes += Number(pendiente);
    grupo.vencidos += seguimiento?.hitos_vencidos_sin_presentacion ?? 0;
    grupo.aTiempo += (seguimiento?.entregas_presentadas ?? 0) - tardias;
    grupo.tardias += tardias;
    porCurso.set(curso.id, grupo);

    avance += metricas.porcentaje_avance;
    aprobadas += Number(metricas.estado_global === "aprobada");
    observadas += Number(metricas.estado_global === "observada");
  }

  const cursos = [...porCurso.values()];
  return {
    cursos,
    pendientes: cursos.reduce((total, curso) => total + curso.pendientes, 0),
    cursosPorRevisar: cursos.filter((curso) => curso.pendientes > 0).length,
    vencidos: cursos.reduce((total, curso) => total + curso.vencidos, 0),
    cursosConVencimientos: cursos.filter((curso) => curso.vencidos > 0).length,
    avancePromedio: carpetas.length > 0 ? Math.round(avance / carpetas.length) : null,
    totalCarpetas: carpetas.length,
    aprobadas,
    observadas,
  };
}
