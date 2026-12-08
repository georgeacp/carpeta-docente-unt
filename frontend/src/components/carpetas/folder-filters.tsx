"use client";

import { CarpetaSummary } from "@/lib/api";
import { useFolderFilters } from "@/hooks/use-folder-filters";
import { SelectField } from "@/components/common/select-field";
import { Button } from "@/components/tailgrids/core/button";

const estadosCarpeta = [
  { id: "en_progreso", nombre: "En elaboración" },
  { id: "completa_en_revision", nombre: "En revisión" },
  { id: "observada", nombre: "Observadas" },
  { id: "aprobada", nombre: "Aprobadas" },
];

const field =
  "min-h-11 w-full rounded-lg border border-input-border bg-input-background px-3 py-2 text-base text-text-primary focus-visible:outline-2 focus-visible:outline-brand-500 sm:text-sm";

export function FolderFilters({
  carpetas,
  filters,
  director = false,
  showStatus = true,
}: {
  carpetas: CarpetaSummary[];
  filters: ReturnType<typeof useFolderFilters>;
  director?: boolean;
  showStatus?: boolean;
}) {
  const semestres = [
    ...new Map(carpetas.map((c) => [c.semestre.id, c.semestre])).values(),
  ];

  const cursos = [
    ...new Map(carpetas.map((c) => [c.curso.id, c.curso])).values(),
  ];

  const docentes = [
    ...new Map(carpetas.map((c) => [c.docente.id, c.docente])).values(),
  ];

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
        <label className="col-span-2 min-w-0 space-y-1 text-sm text-text-secondary sm:col-span-1">
          Buscar
          <input
            type="search"
            className={field}
            value={filters.get("q")}
            onChange={(e) => filters.set("q", e.target.value)}
          />
        </label>
        <SelectField
          label="Semestre"
          value={filters.get("semestre")}
          onChange={(v) => filters.set("semestre", v)}
          emptyLabel="Todos"
          options={semestres.map((s) => ({ id: s.id, nombre: s.nombre }))}
          labelClassName="font-normal text-text-secondary"
        />
        {showStatus && (
          <SelectField
            label="Estado"
            value={filters.get("estado")}
            onChange={(v) => filters.set("estado", v)}
            emptyLabel="Todos"
            options={estadosCarpeta}
            labelClassName="font-normal text-text-secondary"
          />
        )}
        {director && (
          <>
            <SelectField
              label="Curso"
              value={filters.get("curso")}
              onChange={(v) => filters.set("curso", v)}
              emptyLabel="Todos"
              options={cursos.map((c) => ({ id: c.id, nombre: c.nombre }))}
              labelClassName="font-normal text-text-secondary"
            />
            <SelectField
              label="Docente"
              value={filters.get("docente")}
              onChange={(v) => filters.set("docente", v)}
              emptyLabel="Todos"
              options={docentes.map((d) => ({ id: d.id, nombre: d.nombre }))}
              labelClassName="font-normal text-text-secondary"
            />
          </>
        )}
      </div>
      {filters.hasFilters && (
        <Button size="xl" appearance="ghost" onPress={filters.clear}>
          Limpiar filtros
        </Button>
      )}
    </div>
  );
}
