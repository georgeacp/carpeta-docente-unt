"use client";

import type { CatalogoAdmin } from "@/lib/api";
import { AdminCreateDialog } from "./admin-create-dialog";
import { CrearAsignacionForm } from "./crear-asignacion-form";
import { CrearPlantillaForm } from "./crear-plantilla-form";
import { CrearSemestreForm } from "./crear-semestre-form";
import { CrearUsuarioForm } from "./crear-usuario-form";

export const catalogCreateForms = {
  asignaciones: CrearAsignacionForm,
  plantillas: CrearPlantillaForm,
  semestres: CrearSemestreForm,
  usuarios: CrearUsuarioForm,
};

export const titulosCreacion = {
  usuarios: "Nuevo usuario",
  semestres: "Nuevo semestre",
  asignaciones: "Nueva asignación",
  plantillas: "Nuevo ítem documental",
};

export type CatalogCreationSection = keyof typeof catalogCreateForms;

export function CatalogCreateAction({
  section, catalogo, onCreated,
}: {
  section: CatalogCreationSection;
  catalogo: CatalogoAdmin;
  onCreated: () => void;
}) {
  const Form = catalogCreateForms[section];

  return (
    <AdminCreateDialog title={titulosCreacion[section]}>
      {(close) => (
        <Form catalogo={catalogo} onCancel={close} onCreated={() => {
          onCreated();
          close();
        }} />
      )}
    </AdminCreateDialog>
  );
}
