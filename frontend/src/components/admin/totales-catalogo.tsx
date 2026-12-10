import { Book4, Calendar, Folder1, UserMultiple1 } from "@tailgrids/icons";
import { Badge } from "@/components/tailgrids/core/badge";
import { Card } from "@/components/tailgrids/core/card";
import type { CatalogoAdmin } from "@/lib/api";

interface TotalesCatalogoProps {
  catalogo: CatalogoAdmin;
  semestre?: CatalogoAdmin["semestres"][number];
  carpetasDelSemestre: CatalogoAdmin["asignaciones"];
}

const formatoNumero = new Intl.NumberFormat("es-PE");

function cantidad(valor: number, singular: string, plural = `${singular}s`) {
  return `${formatoNumero.format(valor)} ${valor === 1 ? singular : plural}`;
}

export function TotalesCatalogo({ catalogo, semestre, carpetasDelSemestre }: TotalesCatalogoProps) {
  const carpetas = semestre ? carpetasDelSemestre : catalogo.asignaciones;
  const cursosConCarpetas = new Set(carpetas.map(({ curso }) => curso.id)).size;
  const responsables = new Set(carpetas.map(({ docente }) => docente.id)).size;
  const usuariosActivos = catalogo.usuarios.filter(({ activo }) => activo !== false).length;
  const docentes = catalogo.usuarios.filter(({ rol }) => rol === "docente").length;
  const revisores = catalogo.usuarios.filter(({ rol }) => rol === "revisor").length;
  const vigente = catalogo.semestres.find(({ activo }) => activo);
  const cerrados = catalogo.semestres.filter(({ activo }) => !activo).length;
  const totales = [
    {
      nombre: "Usuarios", valor: catalogo.usuarios.length, icono: UserMultiple1, color: "success",
      indicador: cantidad(usuariosActivos, "activo"),
      detalle: `${cantidad(docentes, "docente")} · ${cantidad(revisores, "revisor", "revisores")}`,
    },
    {
      nombre: "Cursos", valor: catalogo.cursos.length, icono: Book4, color: "primary",
      indicador: `${formatoNumero.format(cursosConCarpetas)} con carpeta`,
      detalle: semestre ? `En ${semestre.nombre}` : "Con asignaciones registradas",
    },
    {
      nombre: "Semestres", valor: catalogo.semestres.length, icono: Calendar, color: "gray",
      indicador: cantidad(cerrados, "cerrado"),
      detalle: vigente ? `${vigente.nombre} vigente` : "Sin semestre vigente",
    },
    {
      nombre: "Asignaciones", valor: catalogo.asignaciones.length, icono: Folder1, color: "purple",
      indicador: semestre ? `${formatoNumero.format(carpetas.length)} en ${semestre.nombre}` : undefined,
      detalle: cantidad(responsables, "responsable"),
    },
  ] as const;

  return (
    <section aria-label="Totales del catálogo" className="grid min-w-0 grid-cols-2 gap-3">
      {totales.map(({ nombre, valor, indicador, detalle, icono: Icono, color }) => (
        <Card key={nombre} className="min-w-0 p-3.5 sm:p-4">
          <dl className="flex h-full flex-col">
            <dt className="flex min-w-0 items-center justify-between gap-1.5 border-b border-dashed border-card-border pb-2.5 text-xs font-medium text-text-secondary sm:text-sm">
              {nombre}
              <span className="grid size-7 shrink-0 place-items-center rounded-lg border border-card-border" aria-hidden="true">
                <Icono size={15} focusable="false" />
              </span>
            </dt>
            <dd className="mt-3.5 flex flex-wrap items-baseline justify-between gap-x-1.5 gap-y-0.5">
              <span className="text-2xl leading-8 font-semibold tracking-tight tabular-nums text-text-primary">{formatoNumero.format(valor)}</span>
              {indicador && <Badge size="sm" color={color} wrap className="rounded-md px-1.5">{indicador}</Badge>}
            </dd>
            <dd className="mt-0.5 text-xs leading-5 text-text-secondary">{detalle}</dd>
          </dl>
        </Card>
      ))}
    </section>
  );
}
