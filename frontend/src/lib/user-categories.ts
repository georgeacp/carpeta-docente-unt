import type { SelectOption } from "@/components/common/select-field";
import type { Usuario } from "@/lib/api";

export const USER_CATEGORIES_BY_ROLE: Record<Usuario["rol"], readonly string[]> = {
  docente: [
    "Docente Principal",
    "Docente Asociado",
    "Docente Auxiliar",
    "Docente Contratado",
    "Jefe de Práctica",
  ],
  revisor: [
    "Director de Escuela",
    "Director de Departamento Académico",
    "Comité de Calidad",
  ],
  admin: [
    "Administrador del Sistema",
    "Secretaría Académica",
  ],
};

/**
 * Default category/position assigned when creating or switching to a role.
 */
export function getDefaultCategoryForRole(rol: Usuario["rol"]): string {
  return USER_CATEGORIES_BY_ROLE[rol][0];
}

/**
 * Contextual field label depending on whether the user is a teacher or staff/reviewer.
 */
export function getCategoryLabelForRole(rol: Usuario["rol"]): string {
  return rol === "docente" ? "Categoría Docente" : "Cargo Institucional";
}

/**
 * Returns whether the given category belongs to the standard catalog for the role.
 */
export function isCategoryValidForRole(rol: Usuario["rol"], value: string): boolean {
  return USER_CATEGORIES_BY_ROLE[rol].includes(value.trim());
}

/**
 * Builds select options for the role, preserving a legacy stored value when still valid to keep.
 */
export function getCategoryOptionsForRole(
  rol: Usuario["rol"],
  legacyValue?: string,
): SelectOption[] {
  const base = USER_CATEGORIES_BY_ROLE[rol].map((nombre) => ({
    id: nombre,
    nombre,
  }));
  const trimmed = legacyValue?.trim();
  if (trimmed && !USER_CATEGORIES_BY_ROLE[rol].includes(trimmed)) {
    return [...base, { id: trimmed, nombre: trimmed }];
  }
  return base;
}
