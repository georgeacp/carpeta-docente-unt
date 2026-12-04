"use client";

import { SelectField } from "@/components/common/select-field";

interface FiltroReporteProps {
  etiqueta: string;
  valor: string;
  cambiar: (valor: string) => void;
  opciones: { id: string | number; nombre: string }[];
  vacio?: string;
}

export function FiltroReporte({ etiqueta, valor, cambiar, opciones, vacio }: FiltroReporteProps) {
  return (
    <SelectField
      label={etiqueta}
      value={valor}
      onChange={cambiar}
      options={opciones}
      emptyLabel={vacio}
      className="gap-2"
      labelClassName="text-input-label-text"
    />
  );
}
