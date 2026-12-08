import type { CarpetaDetail, SeccionCarpeta } from "@/lib/api";

export const MENSAJE_SIN_COMENTARIO =
  "No hay un comentario registrado para este ítem.";

export interface CarpetaObservacion {
  key: string;
  origen: "entrega" | "anterior";
  seccionId: number;
  seccionNombre: string;
  texto: string | null;
  resuelta: boolean;
  autor: string | null;
  fecha: string | null;
  entregaId?: number;
  hito?: string;
  intento?: number;
  version?: number;
  documentoId?: number;
  documentoNombre?: string;
  subsanadaEnEntregaId?: number | null;
}

function normalizarTexto(texto?: string | null): string | null {
  if (!texto || !texto.trim()) return null;
  return texto;
}

function timestampMs(fecha: string | null): number {
  if (!fecha) return 0;
  const parsed = Date.parse(fecha);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function getCarpetaObservaciones(
  carpeta: CarpetaDetail,
): CarpetaObservacion[] {
  const seccionesPorId = new Map(
    carpeta.secciones.map((seccion) => [seccion.id, seccion]),
  );
  const observaciones: CarpetaObservacion[] = [];

  for (const entrega of carpeta.ciclo.entregas) {
    if (entrega.estado === "pendiente") continue;
    for (const detalle of entrega.detalles) {
      if (detalle.dictamen !== "observado") continue;
      const seccion = seccionesPorId.get(detalle.seccion_id);
      observaciones.push({
        key: `entrega-${entrega.id}-detalle-${detalle.id}`,
        origen: "entrega",
        seccionId: detalle.seccion_id,
        seccionNombre: seccion?.plantilla.nombre ?? detalle.titulo,
        texto: normalizarTexto(detalle.comentario),
        resuelta: detalle.subsanada_en_entrega_id !== null,
        autor: entrega.director_nombre,
        fecha: entrega.dictaminada_en ?? entrega.enviada_en,
        entregaId: entrega.id,
        hito: entrega.hito,
        intento: entrega.numero,
        version: detalle.version,
        documentoId: detalle.documento_id,
        documentoNombre: detalle.nombre,
        subsanadaEnEntregaId: detalle.subsanada_en_entrega_id,
      });
    }
  }

  for (const seccion of carpeta.secciones) {
    for (const obs of seccion.observaciones) {
      observaciones.push({
        key: `anterior-${seccion.id}-${obs.id}`,
        origen: "anterior",
        seccionId: seccion.id,
        seccionNombre: seccion.plantilla.nombre,
        texto: normalizarTexto(obs.texto),
        resuelta: obs.resuelta,
        autor: obs.revisor_nombre || null,
        fecha: obs.fecha ?? null,
      });
    }
  }

  observaciones.sort((a, b) => {
    if (a.resuelta !== b.resuelta) return a.resuelta ? 1 : -1;
    return timestampMs(b.fecha) - timestampMs(a.fecha);
  });

  return observaciones;
}

export function getObservacionesSeccion(
  carpeta: CarpetaDetail,
  seccion: SeccionCarpeta,
) {
  const items = getCarpetaObservaciones(carpeta).filter(
    (item) => item.seccionId === seccion.id,
  );
  const activas = items.filter((item) => !item.resuelta);
  const subsanadas = items.filter((item) => item.resuelta);
  const sinComentarioRegistrado =
    seccion.estado === "observado" &&
    (activas.length === 0 || activas.every((item) => !item.texto));

  return { activas, subsanadas, sinComentarioRegistrado };
}

export function getObservacionesPendientesYSubsanadas(carpeta: CarpetaDetail) {
  const todas = getCarpetaObservaciones(carpeta);
  const pendientes = todas.filter((item) => !item.resuelta);
  const subsanadas = todas.filter((item) => item.resuelta);
  const conPendiente = new Set(pendientes.map((item) => item.seccionId));

  for (const seccion of carpeta.secciones) {
    if (seccion.estado === "observado" && !conPendiente.has(seccion.id)) {
      pendientes.push({
        key: `sin-detalle-${seccion.id}`,
        origen: "anterior",
        seccionId: seccion.id,
        seccionNombre: seccion.plantilla.nombre,
        texto: null,
        resuelta: false,
        autor: null,
        fecha: null,
      });
    }
  }

  return { pendientes, subsanadas };
}
