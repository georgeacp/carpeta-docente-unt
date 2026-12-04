"use client";

import { useI18n } from "@/context/i18n-context";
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

export type CatalogCreationSection = keyof typeof catalogCreateForms;

export function CatalogCreateAction({
  section, catalogo, onCreated,
}: {
  section: CatalogCreationSection;
  catalogo: CatalogoAdmin;
  onCreated: () => void;
}) {
  const { t } = useI18n();
  const Form = catalogCreateForms[section];

  return (
    <AdminCreateDialog title={t("catalogCreate." + section)}>
      {(close) => (
        <Form catalogo={catalogo} onCancel={close} onCreated={() => {
          onCreated();
          close();
        }} />
      )}
    </AdminCreateDialog>
  );
}
