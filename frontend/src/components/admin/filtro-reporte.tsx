"use client";

import { Select, SelectContent, SelectIndicator, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/tailgrids/core/select";

interface FiltroReporteProps {
  etiqueta: string;
  valor: string;
  cambiar: (valor: string) => void;
  opciones: { id: string | number; nombre: string }[];
  vacio?: string;
}

export function FiltroReporte({ etiqueta, valor, cambiar, opciones, vacio }: FiltroReporteProps) {
  const prefijo = "opcion:";
  return (
    <Select
      className="min-w-0"
      value={prefijo + valor}
      onChange={(clave) => cambiar(String(clave ?? prefijo).slice(prefijo.length))}
    >
      <SelectLabel>{etiqueta}</SelectLabel>
      <SelectTrigger className="min-h-11 w-full min-w-0">
        <SelectValue />
        <SelectIndicator />
      </SelectTrigger>
      <SelectContent>
        {vacio !== undefined && <SelectItem id={prefijo}>{vacio}</SelectItem>}
        {opciones.map((opcion) => (
          <SelectItem key={opcion.id} id={prefijo + opcion.id}>{opcion.nombre}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
