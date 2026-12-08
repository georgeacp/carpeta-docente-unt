"use client";

import {
  CourseFolder,
  type CourseFolderRowMode,
} from "@/components/carpetas/course-folder";
import { FolderListState } from "@/components/carpetas/folder-list-state";
import { SummaryStrip } from "@/components/carpetas/summary-strip";
import {
  parseDocenteTab,
  partitionDocenteCarpetas,
  serializeDocenteReturnQuery,
  type DocenteFolderGroupId,
  type DocenteTab,
} from "@/components/carpetas/teacher-tasks";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { ContentSkeleton } from "@/components/common/content-skeleton";
import Link from "@/components/common/guarded-link";
import { SearchIcon } from "@/components/common/header/icons";
import { RequestError } from "@/components/common/request-error";
import { Button } from "@/components/tailgrids/core/button";
import { OverlayWrapper } from "@/components/tailgrids/core/overlay";
import { Popover } from "@/components/tailgrids/core/popover";
import { Skeleton } from "@/components/tailgrids/core/skeleton";
import { useAuth } from "@/context/auth-context";
import { useFolderFilters } from "@/hooks/use-folder-filters";
import { useInstitutionalQuery } from "@/hooks/use-institutional-query";
import { apiFetchMisCarpetas, type CarpetaSummary } from "@/lib/api";
import { ApiError } from "@/lib/api-error";
import { cn } from "@/utils/cn";
import { ChevronDown, SlidersDoubleHorizontal, Xmark } from "@tailgrids/icons";
import { useSearchParams } from "next/navigation";
import { Suspense, useRef, useState, type KeyboardEvent } from "react";
import { Dialog, Heading } from "react-aria-components";

const ESTADOS_CARPETA = [
  { id: "en_progreso", nombre: "En elaboración" },
  { id: "completa_en_revision", nombre: "En revisión" },
  { id: "observada", nombre: "Observadas" },
  { id: "aprobada", nombre: "Aprobadas" },
] as const;

const GROUP_META: Record<
  DocenteFolderGroupId,
  { title: string; dotClass: string; rowMode: CourseFolderRowMode }
> = {
  "por-hacer": {
    title: "Por hacer",
    dotClass: "bg-amber-500",
    rowMode: "por-hacer",
  },
  "en-revision": {
    title: "En revisión",
    dotClass: "bg-blue-500",
    rowMode: "todas",
  },
  aprobadas: {
    title: "Aprobadas",
    dotClass: "bg-emerald-500",
    rowMode: "todas",
  },
  "en-elaboracion": {
    title: "En elaboración",
    dotClass: "bg-text-tertiary",
    rowMode: "todas",
  },
};

const EMPTY_BY_TAB: Record<
  Exclude<DocenteTab, "todas">,
  { title: string; description: string }
> = {
  "por-hacer": {
    title: "No tiene acciones pendientes",
    description: "Todas sus carpetas están al día, en revisión o aprobadas.",
  },
  "en-revision": {
    title: "No tiene carpetas en revisión",
    description:
      "Las carpetas enviadas al Director de Escuela aparecerán aquí mientras se evalúan.",
  },
  aprobadas: {
    title: "Aún no tiene carpetas aprobadas",
    description:
      "Aquí aparecerán las carpetas cuyo cierre haya sido aprobado.",
  },
};

const selectClass =
  "min-h-10 w-full appearance-none rounded-lg border border-input-border bg-input-background py-2 pr-9 pl-3 text-sm text-text-primary focus-visible:border-input-primary-focus-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500";

export default function DocenteDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="mt-6 space-y-5 px-4 lg:px-6">
          <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div>
              <h1 className="text-2xl leading-8 font-medium tracking-[-0.2px] text-text-primary sm:text-[28px]">
                Mis carpetas
              </h1>
              <p className="mt-1 max-w-2xl text-sm leading-5 text-text-secondary">
                Organice los documentos de sus cursos y revise las observaciones del Director de Escuela.
              </p>
            </div>
            <Breadcrumbs
              items={[{ label: "Docencia" }, { label: "Mis carpetas" }]}
              className="sm:pt-1.5"
            />
          </header>
          <SummaryStrip
            loading
            items={[
              { label: "Carpetas asignadas", value: "—", hint: "Carga lectiva activa" },
              { label: "Avance documental", value: "—", hint: "Promedio de documentos obligatorios" },
              { label: "Documentos aprobados", value: "—", hint: "Documentos cargados sin dictamen" },
              { label: "Ítems observados", value: "—", hint: "Consulte los comentarios en el detalle de cada carpeta" },
            ]}
          />
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Skeleton className="h-11 w-80 max-w-full rounded-xl bg-card-border motion-reduce:animate-none" />
              <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
                <Skeleton className="h-10 flex-1 rounded-lg bg-card-border motion-reduce:animate-none sm:w-52 sm:flex-initial lg:w-60" />
                <Skeleton className="h-10 w-24 shrink-0 rounded-lg bg-card-border motion-reduce:animate-none" />
              </div>
            </div>
            <div className="rounded-xl border-[0.5px] border-card-border bg-card-background p-3 sm:p-4">
              <ContentSkeleton layout="folders" />
            </div>
          </div>
        </div>
      }
    >
      <DocenteDashboard />
    </Suspense>
  );
}

function DocenteDashboard() {
  const { usuario } = useAuth();
  const search = useSearchParams();
  const { data, loading, error, reload } = useInstitutionalQuery(
    ["my-folders"],
    apiFetchMisCarpetas,
  );
  const carpetas = data ?? [];

  const activeTab: DocenteTab = parseDocenteTab(search.get("tab"));
  const returnQuery = serializeDocenteReturnQuery(search);

  const filters = useFolderFilters(carpetas);
  const todas = filters.filtered;
  const partitions = partitionDocenteCarpetas(todas);

  const [filterOpen, setFilterOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<
    Partial<Record<DocenteFolderGroupId, boolean>>
  >({});

  const tabRefs = useRef<Partial<Record<DocenteTab, HTMLButtonElement | null>>>(
    {},
  );

  const tabs: Array<{ id: DocenteTab; label: string; count: number }> = [
    { id: "todas", label: "Todas", count: todas.length },
    { id: "por-hacer", label: "Por hacer", count: partitions.porHacer.length },
    {
      id: "en-revision",
      label: "En revisión",
      count: partitions.enRevision.length,
    },
    { id: "aprobadas", label: "Aprobadas", count: partitions.aprobadas.length },
  ];

  const setTab = (nextTab: DocenteTab) => {
    const next = new URLSearchParams(search.toString());
    if (nextTab === "todas") next.delete("tab");
    else next.set("tab", nextTab);
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${next.size ? `?${next}` : ""}`,
    );
  };

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    let targetIndex: number | null = null;
    if (event.key === "ArrowRight") {
      targetIndex = (currentIndex + 1) % tabs.length;
    } else if (event.key === "ArrowLeft") {
      targetIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    } else if (event.key === "Home") {
      targetIndex = 0;
    } else if (event.key === "End") {
      targetIndex = tabs.length - 1;
    }
    if (targetIndex === null) return;
    event.preventDefault();
    const nextTab = tabs[targetIndex].id;
    setTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  const toggleGroup = (groupId: DocenteFolderGroupId) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const candidateGroups: Array<{
    id: DocenteFolderGroupId;
    items: CarpetaSummary[];
  }> =
    activeTab === "todas"
      ? [
          { id: "por-hacer", items: partitions.porHacer },
          { id: "en-revision", items: partitions.enRevision },
          { id: "aprobadas", items: partitions.aprobadas },
          { id: "en-elaboracion", items: partitions.enElaboracion },
        ]
      : activeTab === "por-hacer"
        ? [{ id: "por-hacer", items: partitions.porHacer }]
        : activeTab === "en-revision"
          ? [{ id: "en-revision", items: partitions.enRevision }]
          : [{ id: "aprobadas", items: partitions.aprobadas }];

  const visibleGroups = candidateGroups.filter(
    (group) => group.items.length > 0,
  );

  const semestres = [
    ...new Map(carpetas.map((c) => [c.semestre.id, c.semestre])).values(),
  ];
  const selectedSemestre = filters.get("semestre");
  const selectedEstado = filters.get("estado");
  const activePopoverFilterCount =
    (selectedSemestre ? 1 : 0) + (selectedEstado ? 1 : 0);

  const selectedSemestreName =
    semestres.find((s) => String(s.id) === selectedSemestre)?.nombre ?? "";
  const selectedEstadoName =
    ESTADOS_CARPETA.find((e) => e.id === selectedEstado)?.nombre ?? "";

  const totalObservadas = carpetas.reduce(
    (acc, c) => acc + c.metricas.observadas,
    0,
  );
  const totalAprobadas = carpetas.reduce(
    (acc, c) => acc + c.metricas.aprobadas,
    0,
  );
  const totalEntregadas = carpetas.reduce(
    (acc, c) => acc + c.metricas.entregadas,
    0,
  );
  const promedioAvance =
    carpetas.length > 0
      ? Math.round(
          carpetas.reduce((acc, c) => acc + c.metricas.porcentaje_avance, 0) /
            carpetas.length,
        )
      : 0;

  return (
    <div className="mt-6 space-y-5 px-4 lg:px-6">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <h1 className="text-2xl leading-8 font-medium tracking-[-0.2px] text-text-primary sm:text-[28px]">
            Mis carpetas
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-5 text-text-secondary">
            Organice los documentos de sus cursos y revise las observaciones del Director de Escuela.
          </p>
        </div>
        <Breadcrumbs
          items={[
            {
              label:
                usuario?.rol === "revisor" ? "Dirección de Escuela" : "Docencia",
            },
            { label: "Mis carpetas" },
          ]}
          className="sm:pt-1.5"
        />
      </header>

      {error && data && (
        <RequestError error={error} onRetry={reload} stale pending={loading} />
      )}

      <SummaryStrip
        loading={loading && !data}
        items={[
          {
            label: "Carpetas asignadas",
            value: !data ? "—" : carpetas.length,
            hint: "Carga lectiva activa",
          },
          {
            label: "Avance documental",
            value: !data ? "—" : `${promedioAvance}%`,
            hint: "Promedio de documentos obligatorios",
          },
          {
            label: "Documentos aprobados",
            value: !data ? "—" : totalAprobadas,
            hint: `${totalEntregadas} documentos cargados sin dictamen`,
          },
          {
            label: "Ítems observados",
            value: !data ? "—" : totalObservadas,
            hint:
              totalObservadas > 0
                ? "Consulte los comentarios en el detalle de cada carpeta"
                : "Sin ítems observados",
            attention: totalObservadas > 0,
          },
        ]}
      />

      <section aria-labelledby="course-list-title" className="space-y-3">
        <h2 id="course-list-title" className="sr-only">
          Carpetas por curso
        </h2>

        {/* Barra de herramientas en una sola fila: pestañas a la izquierda + búsqueda y Filtrar a la derecha */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Vistas de mis carpetas"
            className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-card-border bg-background-gray-primary p-1"
          >
            {tabs.map((tab, index) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  id={`tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="panel-mis-carpetas"
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, index)}
                  className={cn(
                    "inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
                    selected
                      ? "border-card-border bg-card-background text-text-primary shadow-xs"
                      : "border-transparent text-text-secondary hover:text-text-primary",
                  )}
                >
                  <span>{tab.label}</span>
                  {!!data && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-xs tabular-nums",
                        selected
                          ? "bg-brand-100 text-brand-600"
                          : "bg-card-border/60 text-text-tertiary",
                      )}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {(carpetas.length > 0 || filters.hasFilters) && (
            <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto sm:flex-nowrap">
              <div className="relative min-w-0 flex-1 sm:w-52 sm:flex-initial lg:w-60">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-icon-tertiary [&_svg]:size-4"
                >
                  <SearchIcon />
                </span>
                <input
                  type="search"
                  aria-label="Buscar"
                  placeholder="Buscar curso…"
                  value={filters.get("q")}
                  onChange={(e) => filters.set("q", e.target.value)}
                  className="min-h-10 w-full rounded-lg border border-card-border bg-card-background py-1.5 pr-3 pl-9 text-sm text-text-primary placeholder:text-text-tertiary focus-visible:border-input-primary-focus-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
                />
              </div>

              <OverlayWrapper isOpen={filterOpen} onOpenChange={setFilterOpen}>
                <Button
                  type="button"
                  appearance="outline"
                  aria-label={
                    activePopoverFilterCount > 0
                      ? `Filtrar (${activePopoverFilterCount} activos)`
                      : "Filtrar"
                  }
                  className="min-h-10 shrink-0 gap-2 rounded-lg border-card-border bg-card-background px-3.5 text-sm font-medium text-text-primary shadow-none hover:bg-background-gray-primary"
                >
                  <SlidersDoubleHorizontal
                    className="size-4 text-icon-secondary"
                    aria-hidden="true"
                  />
                  <span>Filtrar</span>
                  {activePopoverFilterCount > 0 && (
                    <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-brand-100 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-brand-600">
                      {activePopoverFilterCount}
                    </span>
                  )}
                </Button>

                <Popover
                  placement="bottom end"
                  className="w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-card-border bg-card-background p-4 shadow-lg"
                >
                  <Dialog
                    aria-label="Filtros de carpetas"
                    className="space-y-3.5 outline-none"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Heading
                        slot="title"
                        className="text-sm font-semibold text-text-primary"
                      >
                        Filtros
                      </Heading>
                      {filters.hasFilters && (
                        <button
                          type="button"
                          onClick={() => filters.clear()}
                          className="rounded-sm text-xs font-medium text-brand-600 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
                        >
                          Limpiar
                        </button>
                      )}
                    </div>

                    <label className="block space-y-1 text-xs font-medium text-text-secondary">
                      <span>Semestre</span>
                      <div className="relative">
                        <select
                          aria-label="Semestre"
                          value={selectedSemestre}
                          onChange={(e) =>
                            filters.set("semestre", e.target.value)
                          }
                          className={selectClass}
                        >
                          <option value="">Todos</option>
                          {semestres.map((s) => (
                            <option key={s.id} value={String(s.id)}>
                              {s.nombre}
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-icon-tertiary"
                          aria-hidden="true"
                        />
                      </div>
                    </label>

                    <label className="block space-y-1 text-xs font-medium text-text-secondary">
                      <span>Estado</span>
                      <div className="relative">
                        <select
                          aria-label="Estado"
                          value={selectedEstado}
                          onChange={(e) =>
                            filters.set("estado", e.target.value)
                          }
                          className={selectClass}
                        >
                          <option value="">Todos</option>
                          {ESTADOS_CARPETA.map((estado) => (
                            <option key={estado.id} value={estado.id}>
                              {estado.nombre}
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-icon-tertiary"
                          aria-hidden="true"
                        />
                      </div>
                    </label>
                  </Dialog>
                </Popover>
              </OverlayWrapper>
            </div>
          )}
        </div>

        {/* Chips sutiles cuando hay filtros de semestre/estado activos */}
        {activePopoverFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-text-tertiary">Filtros activos:</span>
            {selectedSemestre && (
              <button
                type="button"
                onClick={() => filters.set("semestre", "")}
                aria-label="Quitar filtro de semestre"
                className="inline-flex items-center gap-1.5 rounded-full border border-card-border bg-card-background px-2.5 py-1 font-medium text-text-secondary transition-colors hover:border-brand-500/50 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
              >
                <span>
                  Semestre: {selectedSemestreName || selectedSemestre}
                </span>
                <Xmark className="size-3.5" aria-hidden="true" />
              </button>
            )}
            {selectedEstado && (
              <button
                type="button"
                onClick={() => filters.set("estado", "")}
                aria-label="Quitar filtro de estado"
                className="inline-flex items-center gap-1.5 rounded-full border border-card-border bg-card-background px-2.5 py-1 font-medium text-text-secondary transition-colors hover:border-brand-500/50 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
              >
                <span>Estado: {selectedEstadoName || selectedEstado}</span>
                <Xmark className="size-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={filters.clear}
              className="rounded-sm px-1.5 py-0.5 font-medium text-brand-600 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
            >
              Limpiar filtros
            </button>
          </div>
        )}

        <div
          id="panel-mis-carpetas"
          role="tabpanel"
          aria-labelledby={`tab-${activeTab}`}
          aria-busy={loading}
          className="rounded-xl border-[0.5px] border-card-border bg-card-background p-3 sm:p-4"
        >
          {loading && !data ? (
            <ContentSkeleton layout="folders" />
          ) : error && !data ? (
            error instanceof ApiError &&
            (error.status === 401 || error.status === 403) ? (
              <div className="p-3">
                <RequestError error={error} onRetry={reload} />
              </div>
            ) : (
              <FolderListState
                title="No pudimos cargar las carpetas"
                description="Compruebe su conexión y vuelva a intentarlo."
                retryLabel="Volver a intentar"
                onRetry={reload}
              />
            )
          ) : carpetas.length === 0 && !filters.hasFilters ? (
            <FolderListState
              title="Aún no tiene carpetas asignadas"
              description="Sus cursos aparecerán aquí cuando se registre su carga lectiva."
            >
              <Link
                href="/items-documentales"
                className="mt-3 inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-brand-600 hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-brand-500"
              >
                Consultar ítems documentales
              </Link>
            </FolderListState>
          ) : visibleGroups.length === 0 && filters.hasFilters ? (
            <FolderListState
              title="No hay carpetas para mostrar"
              description="Pruebe otros filtros o limpie la búsqueda actual."
            >
              <Button
                appearance="outline"
                className="mt-3 min-h-11"
                onPress={filters.clear}
              >
                Limpiar filtros
              </Button>
            </FolderListState>
          ) : visibleGroups.length === 0 && activeTab !== "todas" ? (
            <FolderListState
              title={EMPTY_BY_TAB[activeTab].title}
              description={EMPTY_BY_TAB[activeTab].description}
            >
              <Button
                appearance="outline"
                className="mt-3 min-h-11"
                onPress={() => setTab("todas")}
              >
                Ver todas las carpetas
              </Button>
            </FolderListState>
          ) : (
            <div className="space-y-5">
              {visibleGroups.map((group) => {
                const meta = GROUP_META[group.id];
                const collapsed = Boolean(collapsedGroups[group.id]);
                const headingId = `group-heading-${group.id}`;
                return (
                  <section
                    key={group.id}
                    aria-labelledby={headingId}
                    className="space-y-2.5"
                  >
                    <button
                      id={headingId}
                      type="button"
                      aria-expanded={!collapsed}
                      onClick={() => toggleGroup(group.id)}
                      className="inline-flex items-center gap-2 rounded-md py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
                    >
                      <ChevronDown
                        className={cn(
                          "size-4 shrink-0 text-icon-secondary transition-transform duration-150",
                          collapsed && "-rotate-90",
                        )}
                        aria-hidden="true"
                      />
                      <span
                        aria-hidden="true"
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          meta.dotClass,
                        )}
                      />
                      <span className="text-sm font-semibold text-text-primary">
                        {meta.title}
                      </span>
                      <span className="rounded-full bg-background-gray-primary px-2 py-0.5 text-xs font-medium tabular-nums text-text-secondary">
                        {group.items.length}
                      </span>
                    </button>

                    {!collapsed && (
                      <div className="space-y-2.5">
                        {group.items.map((carpeta) => (
                          <CourseFolder
                            key={carpeta.id}
                            carpeta={carpeta}
                            mode={meta.rowMode}
                            returnQuery={returnQuery}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
