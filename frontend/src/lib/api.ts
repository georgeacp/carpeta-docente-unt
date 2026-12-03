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
  item_ids: number[];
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
  demo_enabled?: boolean;
  semestres: Array<{
    id: number;
    nombre: string;
    inicio: string;
    fin: string;
    fecha_limite: string;
    activo: boolean;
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
    descripcion: string;
    obligatoria: boolean;
    tipos_permitidos: string;
  }>;
  asignaciones: CarpetaSummary[];
}

export interface ConfiguracionCurso {
  curso_id: number;
  semestre_id: number;
  version: number;
  bloqueada: boolean;
  motivo_bloqueo: string | null;
  hitos: Omit<HitoEntrega, "id">[];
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

export async function apiDemoLogin(rol: "docente" | "revisor" | "admin") {
  const res = await request("/api/auth/demo-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rol }),
  });

  return handleResponse<{ access_token: string; usuario: Usuario }>(res);
}

export async function apiFetchMisCarpetas(): Promise<CarpetaSummary[]> {
  const res = await request("/api/carpetas/mis-carpetas", {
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
): Promise<CarpetaDetail> {
  const res = await request(`/api/carpetas/${id}`, {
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

export async function apiVistaReporte(filtros: FiltrosReporte, pagina: number, signal?: AbortSignal, incluirResumen = true) {
  const parametros = parametrosReporte(filtros);
  parametros.set("pagina", String(pagina));
  if (!incluirResumen) parametros.set("incluir_resumen", "false");
  return handleResponse<Omit<VistaReporte, "resumen" | "total"> & {
    resumen: VistaReporte["resumen"] | null; total: number | null;
  }>(await request(`/api/admin/reportes?${parametros}`, {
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
  password?: string;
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
