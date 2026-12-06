"use client";

import { Badge } from "@/components/tailgrids/core/badge";
import type { CarpetaSummary } from "@/lib/api";

export function FolderStatus({ carpeta }: { carpeta: CarpetaSummary }) {
  if (carpeta.estado_ciclo === "aprobada")
    return (
      <Badge color="success" size="sm">
        Aprobada
      </Badge>
    );

  if (carpeta.estado_ciclo === "observada")
    return (
      <Badge color="warning" size="sm">
        Con observaciones
      </Badge>
    );

  if (
    carpeta.estado_ciclo === "enviada" ||
    carpeta.estado_ciclo === "reenviada"
  )
    return (
      <Badge color="primary" size="sm">
        En Revisión
      </Badge>
    );

  return (
    <Badge color="gray" size="sm">
      En elaboración
    </Badge>
  );
}
