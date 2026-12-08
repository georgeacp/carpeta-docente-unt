import type { CarpetaSummary } from "@/lib/api";

export type DocenteTab = "todas" | "por-hacer" | "en-revision" | "aprobadas";

export type DocenteFolderGroupId =
  | "por-hacer"
  | "en-revision"
  | "aprobadas"
  | "en-elaboracion";

export interface DocenteFolderPartitions {
  porHacer: CarpetaSummary[];
  enRevision: CarpetaSummary[];
  aprobadas: CarpetaSummary[];
  enElaboracion: CarpetaSummary[];
}

export interface DocenteFolderAction {
  tipo: "observaciones" | "preparar" | "presentar" | "abrir";
  label: string;
  href: string;
  itemHref?: string;
}

const returnKeys = ["tab", "semestre", "estado", "q"] as const;
const preservedTabs = new Set<string>(["por-hacer", "en-revision", "aprobadas"]);

export function parseDocenteTab(value: string | null): DocenteTab {
  if (value === "por-hacer" || value === "en-revision" || value === "aprobadas") {
    return value;
  }
  return "todas";
}

export function serializeDocenteReturnQuery(params: URLSearchParams): string {
  const next = new URLSearchParams();
  for (const key of returnKeys) {
    const val = params.get(key);
    if (!val) continue;
    if (key === "tab" && !preservedTabs.has(val)) continue;
    next.set(key, val);
  }
  return next.toString();
}

export function buildDocenteBackHref(volverParam: string | null): string {
  if (!volverParam) return "/docente";
  const parsed = new URLSearchParams(volverParam);
  const safe = serializeDocenteReturnQuery(parsed);
  return safe ? `/docente?${safe}` : "/docente";
}

export function resolveDocenteAction(
  carpeta: CarpetaSummary,
  returnQuery = "",
): DocenteFolderAction {
  const volverSuffix = returnQuery
    ? `&volver=${encodeURIComponent(returnQuery)}`
    : "";
  const volverOnly = returnQuery
    ? `?volver=${encodeURIComponent(returnQuery)}`
    : "";

  const accion = carpeta.accion_principal;

  if (
    accion?.tipo === "observaciones" ||
    (!accion && carpeta.estado_ciclo === "observada")
  ) {
    const seccionId = accion?.seccion_id ?? null;
    return {
      tipo: "observaciones",
      label: "Revisar observaciones",
      href: `/docente/carpeta/${carpeta.id}?vista=observaciones${volverSuffix}`,
      itemHref: seccionId
        ? `/docente/carpeta/${carpeta.id}?vista=documentacion&seccion=${seccionId}${volverSuffix}`
        : undefined,
    };
  }

  if (accion?.tipo === "preparar") {
    return {
      tipo: "preparar",
      label: "Preparar entrega",
      href: `/docente/carpeta/${carpeta.id}?vista=entregas&hito=${accion.hito_id}${volverSuffix}`,
    };
  }

  if (accion?.tipo === "presentar") {
    return {
      tipo: "presentar",
      label: "Presentar entrega",
      href: `/docente/carpeta/${carpeta.id}?vista=entregas&hito=${accion.hito_id}${volverSuffix}`,
    };
  }

  return {
    tipo: "abrir",
    label: "Abrir carpeta",
    href: `/docente/carpeta/${carpeta.id}${volverOnly}`,
  };
}

export function sortPorHacer(carpetas: CarpetaSummary[]): CarpetaSummary[] {
  return carpetas
    .filter((carpeta) => Boolean(carpeta.accion_principal))
    .sort(
      (a, b) =>
        Date.parse(a.accion_principal!.fecha_limite) -
          Date.parse(b.accion_principal!.fecha_limite) || a.id - b.id,
    );
}

export function partitionDocenteCarpetas(
  carpetas: CarpetaSummary[],
): DocenteFolderPartitions {
  const porHacerRaw: CarpetaSummary[] = [];
  const enRevision: CarpetaSummary[] = [];
  const aprobadas: CarpetaSummary[] = [];
  const enElaboracion: CarpetaSummary[] = [];

  for (const carpeta of carpetas) {
    if (carpeta.accion_principal) {
      porHacerRaw.push(carpeta);
    } else if (
      carpeta.estado_ciclo === "enviada" ||
      carpeta.estado_ciclo === "reenviada"
    ) {
      enRevision.push(carpeta);
    } else if (carpeta.estado_ciclo === "aprobada") {
      aprobadas.push(carpeta);
    } else {
      enElaboracion.push(carpeta);
    }
  }

  return {
    porHacer: sortPorHacer(porHacerRaw),
    enRevision,
    aprobadas,
    enElaboracion,
  };
}
