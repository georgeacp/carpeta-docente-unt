import { ApiError } from "./api-error";
import { apiMessage } from "./api-message";

export interface Usuario {
  id: number;
  nombre: string;
  email: string;
  rol: "docente" | "revisor" | "admin";
  escuela: string;
  categoria?: string;
  activo?: boolean;
  en_uso?: boolean;
}

export interface MetricasCarpeta {
  total_secciones: number;
  total_obligatorias: number;
  completadas_obligatorias: number;
  aprobadas: number;
  entregadas: number;
  observadas: number;
  pendientes: number;
  porcentaje_avance: number;
  porcentaje_aprobacion: number;
  vencida: boolean;
  estado_global:
    | "aprobada"
    | "completa_en_revision"
    | "observada"
    | "en_progreso"
    | "vencida";
}

export interface CarpetaSummary {
  id: number;
  entrega_pendiente?: {
    id: number;
    hito: string;
    numero: number;
    enviada_en: string;
    dias_en_espera: number;
    documentos_evaluados: number;
    documentos_total: number;
  } | null;
  accion_principal?: {
    tipo: "observaciones" | "preparar" | "presentar";
    hito_id: number;
    hito: string;
    fecha_limite: string;
    prorrogada: boolean;
    vencida: boolean;
    documentos_faltantes: number;
    seccion_id?: number | null;
    observaciones_pendientes?: number;
  } | null;
  seguimiento?: {
    entregas_presentadas: number;
    entregas_tardias: number;
    hitos_vencidos_sin_presentacion: number;
    pendiente_revision: boolean;
  };
  estado_ciclo:
    | "borrador"
    | "en_progreso"
    | "enviada"
    | "reenviada"
    | "observada"
    | "aprobada";
  bloqueada: boolean;
  asignacion_id: number;
  seccion: string;
  fecha_actualizacion: string | null;
  docente: {
    id: number;
    nombre: string;
    email: string;
    escuela: string;
    categoria: string;
  };
  curso: {
    id: number;
    codigo: string;
    nombre: string;
    escuela: string;
    ciclo: number;
  };
  semestre: {
    id: number;
    nombre: string;
    inicio: string;
    fin: string;
    fecha_limite: string;
    activo: boolean;
  };
  metricas: MetricasCarpeta;
}

export interface DocumentoItem {
  id: number;
  nombre: string;
  tamano_mb: number;
  version: number;
  subido_por: string;
  fecha: string;
}

export interface ObservacionItem {
  id: number;
  texto: string;
  resuelta: boolean;
  revisor_nombre: string;
  fecha: string;
}

export interface SeccionCarpeta {
  id: number;
  historica?: boolean;
  estado: "pendiente" | "entregado" | "observado" | "aprobado";
  plantilla: {
    id: number;
    formato_base_id?: number;
    orden: number;
    nombre: string;
    descripcion: string;
    obligatoria: boolean;
    tipos_permitidos: string;
  };
  documentos: DocumentoItem[];
  observaciones: ObservacionItem[];
}

export interface HistorialItem {
  id: number;
  accion: string;
  detalle: string;
  usuario_nombre: string;
  usuario_rol: string;
  fecha: string;
}

export interface CarpetaDetail extends CarpetaSummary {
  secciones: SeccionCarpeta[];
  historial: HistorialItem[];
  ciclo: CicloCarpeta;
}

export interface HitoEntrega {
  id: number;
  codigo: "inicio" | "seguimiento" | "cierre";
  nombre: string;
  fecha_limite: string;
  fecha_limite_original?: string;
  prorrogada?: boolean;
  item_ids: number[];
  secciones_entrega?: number[];
}

export interface ProrrogaItem {
  id: number;
  hito_id: number;
  hito_codigo: "inicio" | "seguimiento" | "cierre" | string;
  hito_nombre: string;
  curso_id: number | null;
  semestre_id: number | null;
  carpeta_id: number | null;
  alcance: "carpeta" | "curso_semestre";
  fecha_limite_anterior: string;
  fecha_limite_nueva: string;
  motivo: string;
  otorgada_por: number;
  otorgante_nombre: string;
  creada_en: string;
}

export interface DocumentoEntrega {
  id: number;
  seccion_id: number;
  documento_id: number;
  titulo: string;
  nombre: string;
  version: number;
  obligatorio: boolean;
  dictamen: "pendiente" | "aprobado" | "observado";
  comentario: string | null;
  subsanada_en_entrega_id: number | null;
}

export interface EntregaCarpeta {
  id: number;
  hito_id: number;
  hito: string;
  numero: number;
  estado: "pendiente" | "aprobada" | "observada";
  enviada_en: string;
  fecha_limite: string;
  tardia: boolean;
  director_id: number | null;
  director_nombre: string | null;
  dictaminada_en: string | null;
  detalles: DocumentoEntrega[];
}

export interface CicloCarpeta {
  estado: CarpetaSummary["estado_ciclo"];
  bloqueada: boolean;
  hitos: HitoEntrega[];
  prorrogas?: ProrrogaItem[];
  entregas: EntregaCarpeta[];
}

export interface ResumenRevisor {
  total_carpetas: number;
  aprobadas: number;
  completas_en_revision: number;
  observadas: number;
  en_progreso: number;
  vencidas: number;
  promedio_avance: number;
}

export interface CatalogoAdmin {
  semestres: Array<{
    id: number;
    nombre: string;
    inicio: string;
    fin: string;
    fecha_limite: string;
    activo: boolean;
    entregas_por_mes?: { mes: string; total: number }[];
  }>;
  cursos: Array<{
    id: number;
    codigo: string;
    nombre: string;
    escuela: string;
    ciclo: number;
  }>;
  usuarios: Usuario[];
  plantillas: Array<{
    id: number;
    orden: number;
    nombre: string;
    descripcion: string | null;
    obligatoria: boolean;
    tipos_permitidos: string;
    es_oficial?: boolean;
    semestre_id?: number | null;
    en_uso?: boolean;
  }>;
  asignaciones: CarpetaSummary[];
}

export type TipoVistaPrevia = "pdf" | "image" | null;

export interface FormatoDescargable {
  id: number;
  titulo: string;
  descripcion: string | null;
  plantilla_id: number | null;
  plantilla_nombre: string | null;
  nombre_archivo: string;
  extension: string;
  tamano_mb: number;
  archivo_vacio: boolean;
  disponible?: boolean;
  previsualizable: boolean;
  subido_por: string;
  fecha_creacion: string | null;
  fecha_actualizacion: string | null;
}

export interface ItemCatalogoDocumental {
  id: number;
  codigo: string;
  nombre: string;
  orden: number;
  descripcion: string | null;
  obligatoria: boolean;
  tipos_permitidos: string;
  editable: boolean;
  en_uso?: boolean;
  formatos: FormatoDescargable[];
}

export interface CatalogoDocumental {
  semestre_id: number | null;
  semestres: { id: number; nombre: string }[];
  items: ItemCatalogoDocumental[];
}

export interface MigracionCatalogo {
  aplicada: boolean;
  puede_aplicar: boolean;
  motivo: string | null;
  token: string;
  items: { id: number; nombre: string }[];
  hitos: { id: number; nombre: string }[];
  carpetas: {
    id: number;
    seccion: string;
    estado: string;
    pendientes: number[];
    documentos: {
      id: number;
      nombre: string;
      version: number;
      item_anterior: string;
      disponible: boolean;
      destinos: number[];
      sugerencia: number | null;
    }[];
  }[];
}

export function tipoVistaPrevia(nombre: string): TipoVistaPrevia {
  const limpio = nombre.trim();
  const punto = limpio.lastIndexOf(".");
  if (punto < 0) return null;
  const ext = limpio.slice(punto + 1).toLowerCase();
  if (ext === "pdf") return "pdf";
  if (ext === "png" || ext === "jpg" || ext === "jpeg") return "image";
  return null;
}

export interface ConfiguracionCurso {
  curso_id: number;
  semestre_id: number;
  version: number;
  bloqueada: boolean;
  motivo_bloqueo: string | null;
  hitos: Array<Omit<HitoEntrega, "id"> & { id?: number | null }>;
  plantilla_ids?: number[];
}

export type TipoReporte = "avance" | "docente" | "pendientes";
export type FiltrosReporte = {
  tipo: TipoReporte;
  semestre_id: string;
  curso_id: string;
  docente_id: string;
  seccion: string;
  hito: string;
  orden?: string;
  direccion?: "asc" | "desc";
};

type OpcionReporte = { id: number; nombre: string };
export interface OpcionesReporte {
  semestres: (OpcionReporte & { activo: boolean })[];
  cursos: OpcionReporte[];
  docentes: OpcionReporte[];
  secciones: string[];
}

export interface VistaReporte {
  titulo: string;
  columnas: [string, string][];
  resumen: Record<string, number>;
  filas: Record<string, string | number>[];
  total: number;
  pagina: number;
  por_pagina: number;
}

export async function apiFetchConfiguracion(
  curso: number,
  semestre: number,
  signal?: AbortSignal,
): Promise<ConfiguracionCurso> {
  return handleResponse(
    await request(
      `/api/admin/cursos/${curso}/semestres/${semestre}/configuracion`,
      { headers: getAuthHeaders(), signal },
    ),
  );
}

export async function apiGuardarConfiguracion(
  configuracion: ConfiguracionCurso,
): Promise<ConfiguracionCurso> {
  const { curso_id, semestre_id, version, hitos } = configuracion;

  return handleResponse(
    await request(
      `/api/admin/cursos/${curso_id}/semestres/${semestre_id}/configuracion`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ version, hitos }),
      },
    ),
  );
}

function getAuthHeaders(): HeadersInit {
  if (typeof window === "undefined") return {};
  const token = localStorage.getItem("unt_jwt_token");

  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch (cause) {
    if (init?.signal?.aborted) throw cause;
    throw new ApiError(
      null,
      "No se pudo conectar con el servidor. Comprueba tu conexión y vuelve a intentarlo.",
    );
  }
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = "Error en la solicitud al servidor.";

    try {
      const errData = await res.json();
      msg = apiMessage(errData.detail);
    } catch {
      // ignore
    }

    throw new ApiError(res.status, msg);
  }

  return res.json();
}

export async function apiLogin(email: string, password: string) {
  const res = await request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  return handleResponse<{ access_token: string; usuario: Usuario }>(res);
}

export async function apiFetchMisCarpetas(signal?: AbortSignal): Promise<CarpetaSummary[]> {
  const res = await request("/api/carpetas/mis-carpetas", {
    signal,
    headers: { ...getAuthHeaders() },
  });

  return handleResponse<CarpetaSummary[]>(res);
}

export async function apiFetchUsuario(signal?: AbortSignal): Promise<Usuario> {
  const res = await request("/api/auth/me", {
    headers: getAuthHeaders(),
    signal,
    cache: "no-store",
  });

  return handleResponse<Usuario>(res);
}

export async function apiFetchCarpetaDetalle(
  id: number,
  signal?: AbortSignal,
  vista: "docente" | "revision" = "docente",
): Promise<CarpetaDetail> {
  const query = vista === "revision" ? "?vista=revision" : "";
  const res = await request(`/api/carpetas/${id}${query}`, {
    signal,
    headers: { ...getAuthHeaders() },
  });

  return handleResponse<CarpetaDetail>(res);
}

export async function apiSubirDocumento(
  seccionId: number,
  archivo: File,
): Promise<CarpetaDetail> {
  const formData = new FormData();
  formData.append("archivo", archivo);

  const res = await request(`/api/carpetas/secciones/${seccionId}/documentos`, {
    method: "POST",
    headers: { ...getAuthHeaders() },
    body: formData,
  });

  return handleResponse<CarpetaDetail>(res);
}

export async function apiFetchCarpetasRevisor(
  estadoGlobal = "todos",
  signal?: AbortSignal,
): Promise<{
  resumen: ResumenRevisor;
  carpetas: CarpetaSummary[];
}> {
  const res = await request(
    `/api/revision/carpetas?estado_global=${encodeURIComponent(estadoGlobal)}`,
    {
      signal,
      headers: { ...getAuthHeaders() },
    },
  );

  return handleResponse<{
    resumen: ResumenRevisor;
    carpetas: CarpetaSummary[];
  }>(res);
}

export async function apiFetchCatalogoAdmin(
  signal?: AbortSignal,
): Promise<CatalogoAdmin> {
  const res = await request("/api/admin/catalogo", {
    signal,
    headers: { ...getAuthHeaders() },
  });

  return handleResponse<CatalogoAdmin>(res);
}

function parametrosReporte(filtros: FiltrosReporte) {
  return new URLSearchParams(
    Object.entries(filtros).filter(([clave, valor]) => valor && (clave !== "hito" || filtros.tipo === "pendientes")),
  );
}

export async function apiOpcionesReporte(signal?: AbortSignal) {
  return handleResponse<OpcionesReporte>(await request("/api/admin/reportes/opciones", {
    signal, headers: getAuthHeaders(), cache: "no-store",
  }));
}

export async function apiVistaReporte(filtros: FiltrosReporte, pagina: number, signal?: AbortSignal) {
  const parametros = parametrosReporte(filtros);
  parametros.set("pagina", String(pagina));
  return handleResponse<VistaReporte>(await request(`/api/admin/reportes?${parametros}`, {
    signal, headers: getAuthHeaders(), cache: "no-store",
  }));
}

export async function apiDescargarReporte(filtros: FiltrosReporte, formato: "xlsx" | "pdf") {
  const respuesta = await request(`/api/admin/reportes/${formato}?${parametrosReporte(filtros)}`, {
    headers: getAuthHeaders(), cache: "no-store",
  });
  await descargarArchivo(respuesta, `reporte-${filtros.tipo}.${formato}`);
}

export async function apiEnviarEntrega(
  carpetaId: number,
  hitoId: number,
): Promise<CarpetaDetail> {
  const res = await request(`/api/carpetas/${carpetaId}/entregas`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify({ hito_id: hitoId }),
  });

  return handleResponse<CarpetaDetail>(res);
}

export async function apiEvaluarDocumento(
  entregaId: number,
  detalleId: number,
  dictamen: "aprobado" | "observado",
  comentario: string,
): Promise<CarpetaDetail> {
  const res = await request(
    `/api/revision/entregas/${entregaId}/documentos/${detalleId}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ dictamen, comentario }),
    },
  );

  return handleResponse<CarpetaDetail>(res);
}

export async function apiConcluirEntrega(
  entregaId: number,
): Promise<CarpetaDetail> {
  const res = await request(`/api/revision/entregas/${entregaId}/dictamen`, {
    method: "POST",
    headers: { ...getAuthHeaders() },
  });

  return handleResponse<CarpetaDetail>(res);
}

export async function apiDescargarDocumento(
  documentoId: number,
  nombre: string,
): Promise<void> {
  const res = await request(
    `/api/carpetas/documentos/${documentoId}/descargar`,
    {
      headers: { ...getAuthHeaders() },
    },
  );

  await descargarArchivo(res, nombre);
}

async function obtenerBlobVista(
  url: string,
  signal?: AbortSignal,
): Promise<{ url: string; contentType: string }> {
  const res = await request(url, {
    headers: { ...getAuthHeaders() },
    signal,
    cache: "no-store",
  });
  if (!res.ok) {
    await handleResponse(res);
  }
  const blob = await res.blob();
  const contentType =
    res.headers.get("content-type") || blob.type || "application/octet-stream";
  return {
    url: URL.createObjectURL(blob),
    contentType,
  };
}

export async function apiObtenerVistaDocumento(
  documentoId: number,
  signal?: AbortSignal,
): Promise<{ url: string; contentType: string }> {
  return obtenerBlobVista(`/api/carpetas/documentos/${documentoId}/ver`, signal);
}

export async function apiObtenerVistaFormato(
  formatoId: number,
  signal?: AbortSignal,
): Promise<{ url: string; contentType: string }> {
  return obtenerBlobVista(`/api/formatos/${formatoId}/ver`, signal);
}

export async function apiFetchFormatos(
  plantillaId?: number,
  signal?: AbortSignal,
): Promise<FormatoDescargable[]> {
  const query =
    plantillaId !== undefined
      ? `?plantilla_id=${encodeURIComponent(String(plantillaId))}`
      : "";
  const res = await request(`/api/formatos${query}`, {
    headers: { ...getAuthHeaders() },
    signal,
    cache: "no-store",
  });
  return handleResponse<FormatoDescargable[]>(res);
}

export async function apiFetchCatalogoDocumental(signal?: AbortSignal) {
  const res = await request("/api/formatos/items-documentales", {
    headers: getAuthHeaders(),
    signal,
    cache: "no-store",
  });
  return handleResponse<CatalogoDocumental>(res);
}

export async function apiPrevisualizarMigracionCatalogo(curso: number, semestre: number, signal?: AbortSignal) {
  const res = await request(`/api/admin/cursos/${curso}/semestres/${semestre}/migracion-catalogo`, {
    headers: getAuthHeaders(),
    signal,
    cache: "no-store",
  });
  return handleResponse<MigracionCatalogo>(res);
}

export async function apiAplicarMigracionCatalogo(
  curso: number,
  semestre: number,
  token: string,
  correspondencias: { documento_id: number; plantilla_id: number }[],
) {
  const res = await request(`/api/admin/cursos/${curso}/semestres/${semestre}/migracion-catalogo`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify({ token, correspondencias }),
  });
  return handleResponse<{ ok: boolean; cambio_id: number }>(res);
}

export async function apiDescargarEvidenciaMigracion(curso: number, semestre: number, id: number, nombre: string) {
  const res = await request(`/api/admin/cursos/${curso}/semestres/${semestre}/migracion-catalogo/documentos/${id}`, {
    headers: getAuthHeaders(),
    cache: "no-store",
  });
  await descargarArchivo(res, nombre);
}

export async function apiDescargarFormato(
  formatoId: number,
  nombreArchivo: string,
): Promise<void> {
  const res = await request(`/api/formatos/${formatoId}/descargar`, {
    headers: { ...getAuthHeaders() },
    cache: "no-store",
  });
  await descargarArchivo(res, nombreArchivo);
}

export async function apiCrearFormato(payload: {
  titulo: string;
  descripcion?: string | null;
  plantilla_id?: number | null;
  archivo: File;
}): Promise<FormatoDescargable> {
  const formData = new FormData();
  formData.append("titulo", payload.titulo);
  if (payload.descripcion !== undefined && payload.descripcion !== null) {
    formData.append("descripcion", payload.descripcion);
  }
  if (payload.plantilla_id !== undefined && payload.plantilla_id !== null) {
    formData.append("plantilla_id", String(payload.plantilla_id));
  }
  formData.append("archivo", payload.archivo);

  const res = await request("/api/admin/formatos", {
    method: "POST",
    headers: { ...getAuthHeaders() },
    body: formData,
  });
  return handleResponse<FormatoDescargable>(res);
}

export async function apiActualizarFormato(
  formatoId: number,
  payload: {
    titulo: string;
    descripcion?: string | null;
    plantilla_id?: number | null;
    archivo?: File | null;
  },
): Promise<FormatoDescargable> {
  const formData = new FormData();
  formData.append("titulo", payload.titulo);
  formData.append("descripcion", payload.descripcion ?? "");
  formData.append(
    "plantilla_id",
    payload.plantilla_id !== undefined && payload.plantilla_id !== null
      ? String(payload.plantilla_id)
      : "",
  );
  if (payload.archivo) {
    formData.append("archivo", payload.archivo);
  }

  const res = await request(`/api/admin/formatos/${formatoId}`, {
    method: "PUT",
    headers: { ...getAuthHeaders() },
    body: formData,
  });
  return handleResponse<FormatoDescargable>(res);
}

export async function apiEliminarFormato(
  formatoId: number,
): Promise<{ ok: boolean; id: number }> {
  const res = await request(`/api/admin/formatos/${formatoId}`, {
    method: "DELETE",
    headers: { ...getAuthHeaders() },
  });
  return handleResponse<{ ok: boolean; id: number }>(res);
}

async function descargarArchivo(res: Response, nombre: string) {
  if (!res.ok) await handleResponse(res);
  const url = URL.createObjectURL(await res.blob());
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function apiCrearSemestre(payload: {
  nombre: string;
  inicio: string;
  fin: string;
  fecha_limite: string;
  activo: boolean;
}) {
  const res = await request("/api/admin/semestres", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify(payload),
  });

  return handleResponse(res);
}

export async function apiCrearCurso(payload: {
  codigo: string;
  nombre: string;
  escuela: string;
  ciclo: number;
}) {
  const res = await request("/api/admin/cursos", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify(payload),
  });

  return handleResponse(res);
}

export async function apiCrearUsuario(payload: {
  nombre: string;
  email: string;
  password: string;
  rol: string;
  escuela: string;
  categoria: string;
}) {
  const res = await request("/api/admin/usuarios", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify(payload),
  });

  return handleResponse(res);
}

export async function apiCrearAsignacion(payload: {
  docente_id: number;
  curso_id: number;
  semestre_id: number;
  seccion: string;
}) {
  const res = await request("/api/admin/asignaciones", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify(payload),
  });

  return handleResponse<CarpetaSummary>(res);
}

export async function apiLogout() {
  const res = await request("/api/auth/logout", {
    method: "POST",
    headers: { ...getAuthHeaders() },
  });
  return handleResponse<{ ok: boolean }>(res);
}

export async function apiCambiarContrasena(
  contrasena_actual: string,
  contrasena_nueva: string,
) {
  const res = await request("/api/auth/cambiar-contrasena", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify({ contrasena_actual, contrasena_nueva }),
  });
  return handleResponse<{
    access_token: string;
    usuario: Usuario;
    mensaje: string;
  }>(res);
}

async function actualizarActivo(recurso: "semestres" | "usuarios", id: number, activo: boolean) {
  const res = await request(`/api/admin/${recurso}/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify({ activo }),
  });
  return handleResponse<{ ok: boolean }>(res);
}

export const apiActivarSemestre = (id: number) => actualizarActivo("semestres", id, true);
export const apiActualizarEstadoUsuario = (id: number, activo: boolean) =>
  actualizarActivo("usuarios", id, activo);

export async function apiActualizarSemestre(
  semestreId: number,
  payload: {
    nombre: string;
    inicio: string;
    fin: string;
    fecha_limite: string;
    activo: boolean;
  },
) {
  const res = await request(`/api/admin/semestres/${semestreId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify(payload),
  });
  return handleResponse(res);
}

export async function apiActualizarCurso(
  cursoId: number,
  payload: {
    codigo: string;
    nombre: string;
    escuela: string;
    ciclo: number;
  },
) {
  const res = await request(`/api/admin/cursos/${cursoId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify(payload),
  });
  return handleResponse(res);
}

export async function apiActualizarUsuario(
  usuarioId: number,
  payload: {
    nombre: string;
    email: string;
    rol: "docente" | "revisor" | "admin";
    escuela: string;
    categoria: string;
    activo: boolean;
  },
) {
  const res = await request(`/api/admin/usuarios/${usuarioId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify(payload),
  });
  return handleResponse<Usuario>(res);
}

export async function apiRestablecerContrasenaUsuario(
  usuarioId: number,
  password: string,
) {
  const res = await request(
    `/api/admin/usuarios/${usuarioId}/restablecer-contrasena`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ password }),
    },
  );
  return handleResponse<{ ok: boolean; id: number }>(res);
}

export async function apiEliminarUsuario(usuarioId: number) {
  const res = await request(`/api/admin/usuarios/${usuarioId}`, {
    method: "DELETE",
    headers: { ...getAuthHeaders() },
  });
  return handleResponse<{ ok: boolean; id: number }>(res);
}

export async function apiActualizarAsignacion(
  asignacionId: number,
  payload: { docente_id: number; seccion: string },
) {
  const res = await request(`/api/admin/asignaciones/${asignacionId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify(payload),
  });
  return handleResponse<CarpetaSummary>(res);
}

export async function apiEliminarAsignacion(asignacionId: number) {
  const res = await request(`/api/admin/asignaciones/${asignacionId}`, {
    method: "DELETE",
    headers: { ...getAuthHeaders() },
  });
  return handleResponse<{ ok: boolean; id: number }>(res);
}

export async function apiCrearPlantilla(payload: {
  nombre: string;
  descripcion: string | null;
  obligatoria: boolean;
  orden: number;
  tipos_permitidos: string;
}) {
  const res = await request("/api/admin/plantillas", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify(payload),
  });
  return handleResponse(res);
}

export async function apiActualizarPlantilla(
  plantillaId: number,
  payload: {
    nombre: string;
    descripcion: string | null;
    obligatoria: boolean;
    orden: number;
    tipos_permitidos: string;
  },
) {
  const res = await request(`/api/admin/plantillas/${plantillaId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify(payload),
  });
  return handleResponse(res);
}

export async function apiFetchProrrogas(
  params: { curso_id?: number; semestre_id?: number; carpeta_id?: number },
  signal?: AbortSignal,
): Promise<ProrrogaItem[]> {
  const search = new URLSearchParams();
  if (params.curso_id) search.set("curso_id", String(params.curso_id));
  if (params.semestre_id) search.set("semestre_id", String(params.semestre_id));
  if (params.carpeta_id) search.set("carpeta_id", String(params.carpeta_id));
  const res = await request(`/api/admin/prorrogas?${search}`, {
    headers: { ...getAuthHeaders() },
    signal,
    cache: "no-store",
  });
  return handleResponse<ProrrogaItem[]>(res);
}

export async function apiCrearProrrogaAdmin(payload: {
  hito_id?: number;
  curso_id?: number;
  semestre_id?: number;
  hito_codigo?: "inicio" | "seguimiento" | "cierre";
  carpeta_id?: number | null;
  fecha_limite_nueva: string;
  motivo: string;
}) {
  const res = await request("/api/admin/prorrogas", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify(payload),
  });
  return handleResponse<ProrrogaItem>(res);
}

export async function apiCrearProrrogaRevisor(
  carpetaId: number,
  payload: {
    hito_id: number;
    fecha_limite_nueva: string;
    motivo: string;
  },
) {
  const res = await request(`/api/revision/carpetas/${carpetaId}/prorrogas`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify(payload),
  });
  return handleResponse<CarpetaDetail>(res);
}
