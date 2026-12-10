import { useId } from "react";
import { Card } from "@/components/tailgrids/core/card";
import type { CatalogoAdmin } from "@/lib/api";

const ancho = 600;
const alto = 150;
const niveles = [4, 3, 2, 1, 0];
const mesCorto = new Intl.DateTimeFormat("es-PE", { month: "short", timeZone: "UTC" });
const mesCompleto = new Intl.DateTimeFormat("es-PE", { month: "long", year: "numeric", timeZone: "UTC" });

function indiceMes(fecha: string) {
  return Number(fecha.slice(0, 4)) * 12 + Number(fecha.slice(5, 7)) - 1;
}

function fechaMes(indice: number) {
  const anio = String(Math.floor(indice / 12)).padStart(4, "0");
  const mes = String(indice % 12 + 1).padStart(2, "0");
  return new Date(`${anio}-${mes}-01T00:00:00Z`);
}

type Semestre = CatalogoAdmin["semestres"][number];

function SerieMensual({ semestre, entregas }: { semestre: Semestre; entregas: NonNullable<Semestre["entregas_por_mes"]> }) {
  const degradado = useId();
  const porMes = new Map(entregas.map(({ mes, total }) => [indiceMes(mes), total]));
  const primero = Math.min(indiceMes(semestre.inicio), ...porMes.keys());
  const ultimo = Math.max(indiceMes(semestre.fin), ...porMes.keys());
  const maximo = Math.max(4, Math.ceil(Math.max(...porMes.values()) / 4) * 4);
  const posicion = (mes: number) => ultimo === primero ? ancho / 2 : ((mes - primero) / (ultimo - primero)) * ancho;
  const meses = new Set([primero, ultimo]);
  for (const mes of porMes.keys()) {
    meses.add(Math.max(primero, mes - 1));
    meses.add(mes);
    meses.add(Math.min(ultimo, mes + 1));
  }
  const puntos = [...meses].sort((a, b) => a - b).map((mes) => ({
    x: posicion(mes),
    y: alto - ((porMes.get(mes) ?? 0) / maximo) * alto,
  }));
  const inicio = puntos[0];
  const fin = puntos[puntos.length - 1];
  const curva = puntos.slice(1).map((punto, indice) => {
    const anterior = puntos[indice];
    const medio = (anterior.x + punto.x) / 2;
    return `C ${medio} ${anterior.y} ${medio} ${punto.y} ${punto.x} ${punto.y}`;
  });
  const linea = [`M ${inicio.x} ${inicio.y}`, ...curva].join(" ");
  const relleno = `${linea} L ${fin.x} ${alto} L ${inicio.x} ${alto} Z`;
  const paso = Math.max(1, Math.ceil((ultimo - primero) / 5));
  const etiquetas = Array.from({ length: Math.floor((ultimo - primero) / paso) + 1 }, (_, i) => primero + i * paso);
  if (etiquetas[etiquetas.length - 1] !== ultimo) etiquetas.push(ultimo);

  return (
    <>
      <div aria-hidden="true" className="relative mt-5 mr-3 mb-7 ml-8">
        <svg viewBox={`0 0 ${ancho} ${alto}`} preserveAspectRatio="none" className="block h-40 w-full overflow-visible">
          <defs>
            <linearGradient id={degradado} x2="0" y2="1">
              <stop offset="0%" stopColor="var(--badge-primary-icon-color)" stopOpacity="0.24" />
              <stop offset="100%" stopColor="var(--badge-primary-icon-color)" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {niveles.map((nivel) => {
            const y = alto - (nivel / 4) * alto;
            return <line key={nivel} x1="0" x2={ancho} y1={y} y2={y} stroke="var(--card-border)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />;
          })}
          <path d={relleno} fill={`url(#${degradado})`} />
          <path d={linea} fill="none" stroke="var(--badge-primary-icon-color)" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          {puntos.length === 1 && <circle cx={inicio.x} cy={inicio.y} r="4" fill="var(--badge-primary-icon-color)" />}
        </svg>
        {niveles.map((nivel) => (
          <span key={nivel} className="absolute right-full mr-2 -translate-y-1/2 text-xs tabular-nums text-text-tertiary" style={{ top: `${100 - (nivel / 4) * 100}%` }}>
            {(maximo / 4) * nivel}
          </span>
        ))}
        {etiquetas.map((mes) => (
          <span key={mes} className="absolute top-full mt-2 -translate-x-1/2 text-xs text-text-tertiary capitalize" style={{ left: `${(posicion(mes) / ancho) * 100}%` }}>
            {mesCorto.format(fechaMes(mes)).replace(".", "")}
          </span>
        ))}
      </div>
      <dl className="sr-only">
        {entregas.map(({ mes, total }) => (
          <div key={mes}>
            <dt>{mesCompleto.format(fechaMes(indiceMes(mes)))}</dt>
            <dd>{total} {total === 1 ? "entrega" : "entregas"}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

export function EvolucionEntregas({ semestre }: { semestre?: Semestre }) {
  const entregas = semestre?.entregas_por_mes;
  const total = entregas?.reduce((suma, mes) => suma + mes.total, 0) ?? 0;

  return (
    <section aria-labelledby="evolucion-entregas" className="min-w-0">
      <Card className="h-full">
        <h3 id="evolucion-entregas" className="font-semibold text-text-primary">Entregas por mes</h3>
        {semestre && entregas && total > 0 ? (
          <>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-text-primary">
              {total} <span className="text-sm font-normal text-text-secondary">{total === 1 ? "entrega presentada" : "entregas presentadas"}</span>
            </p>
            <SerieMensual semestre={semestre} entregas={entregas} />
          </>
        ) : (
          <p className="mt-2 text-sm text-text-secondary">
            {entregas ? "Aún no hay entregas presentadas en este semestre." : "No hay datos mensuales para mostrar."}
          </p>
        )}
      </Card>
    </section>
  );
}
