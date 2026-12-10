import type { Usuario } from "@/lib/api";

export function rutaInicio(rol: Usuario["rol"]) {
  if (rol === "admin") return "/admin";
  if (rol === "revisor") return "/revisor";
  return "/docente";
}
