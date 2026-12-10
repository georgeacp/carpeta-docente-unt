"use client";

import { useEffect, useRef } from "react";

const ancho = 320;
const alto = 286;

function proyectar(longitud: number, latitud: number) {
  return { x: 44 + (longitud + 81.8) * 18, y: 14 - latitud * 14 };
}

const contorno = [
  [-80.4, -3.4], [-78.9, -3.1], [-78.5, -4.9], [-77.5, -4.6], [-76.6, -2.7], [-75.5, -0.1],
  [-74.5, -0.6], [-73.1, -2.1], [-70.1, -4.2], [-71.3, -4.6], [-72.7, -6.7], [-73.8, -7.4],
  [-73.6, -8.4], [-73.1, -9.4], [-71.3, -10], [-70.6, -9.5], [-70.5, -11.3], [-69.6, -10.9],
  [-68.7, -12.5], [-69.5, -13.6], [-69.1, -15.1], [-69.7, -16.5], [-69.6, -17.2], [-70.4, -18.3],
  [-72.7, -16.6], [-75.4, -14.7], [-76.4, -13.7], [-77.2, -12.2], [-78.3, -9.7], [-79.3, -8.2],
  [-79.8, -6.9], [-81.3, -5.7], [-81.2, -4.4],
].map(([longitud, latitud]) => proyectar(longitud, latitud));

function dentroDelContorno(x: number, y: number) {
  let dentro = false;
  for (const [indice, extremo] of contorno.entries()) {
    const origen = contorno[(indice + contorno.length - 1) % contorno.length];
    if ((extremo.y > y) !== (origen.y > y) &&
      x < extremo.x + ((origen.x - extremo.x) * (y - extremo.y)) / (origen.y - extremo.y)) {
      dentro = !dentro;
    }
  }
  return dentro;
}

const puntos: { x: number; y: number }[] = [];
for (let y = 14; y < alto; y += 6) {
  for (let x = 44; x < ancho - 30; x += 6) {
    if (dentroDelContorno(x, y)) puntos.push({ x, y });
  }
}

const trujillo = proyectar(-79.04, -8.11);
const destinos = [proyectar(-73.25, -3.75), proyectar(-77.04, -12.05), proyectar(-71.97, -13.52)];

export function LoginConnections() {
  const elemento = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = elemento.current;
    const dibujo = canvas?.getContext("2d");
    if (!canvas || !dibujo) return;

    const reducir = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let cuadro = 0;
    let colorPuntos = "";
    let colorRutas = "";

    const pintar = (tiempo?: number) => {
      const escala = Math.min(canvas.width / ancho, canvas.height / alto);
      dibujo.setTransform(1, 0, 0, 1, 0, 0);
      dibujo.clearRect(0, 0, canvas.width, canvas.height);
      dibujo.setTransform(escala, 0, 0, escala, (canvas.width - ancho * escala) / 2, 0);

      dibujo.fillStyle = colorPuntos;
      dibujo.globalAlpha = 0.28;
      dibujo.beginPath();
      for (const { x, y } of puntos) {
        dibujo.moveTo(x + 1.35, y);
        dibujo.arc(x, y, 1.35, 0, Math.PI * 2);
      }
      dibujo.fill();

      dibujo.strokeStyle = colorRutas;
      dibujo.fillStyle = colorRutas;
      dibujo.lineWidth = 1.5;
      for (const [indice, destino] of destinos.entries()) {
        const centro = { x: (trujillo.x + destino.x) / 2 + 11, y: (trujillo.y + destino.y) / 2 - 29 };
        dibujo.globalAlpha = 0.5;
        dibujo.beginPath();
        dibujo.moveTo(trujillo.x, trujillo.y);
        dibujo.quadraticCurveTo(centro.x, centro.y, destino.x, destino.y);
        dibujo.stroke();
        dibujo.globalAlpha = 0.85;
        dibujo.beginPath();
        dibujo.arc(destino.x, destino.y, 3, 0, Math.PI * 2);
        dibujo.fill();

        if (tiempo === undefined) continue;
        const fase = ((tiempo + indice * 900) % 4800) / 1900;
        if (fase >= 1) continue;
        const resto = 1 - fase;
        const x = resto ** 2 * trujillo.x + 2 * resto * fase * centro.x + fase ** 2 * destino.x;
        const y = resto ** 2 * trujillo.y + 2 * resto * fase * centro.y + fase ** 2 * destino.y;
        dibujo.globalAlpha = Math.sin(fase * Math.PI);
        dibujo.beginPath();
        dibujo.arc(x, y, 4, 0, Math.PI * 2);
        dibujo.fill();
      }

      dibujo.globalAlpha = 0.18;
      dibujo.beginPath();
      dibujo.arc(trujillo.x, trujillo.y, 9, 0, Math.PI * 2);
      dibujo.fill();
      dibujo.globalAlpha = 1;
      dibujo.beginPath();
      dibujo.arc(trujillo.x, trujillo.y, 4.5, 0, Math.PI * 2);
      dibujo.fill();
    };

    const animar = (tiempo: number) => {
      pintar(tiempo);
      cuadro = requestAnimationFrame(animar);
    };

    const sincronizarMovimiento = () => {
      cancelAnimationFrame(cuadro);
      if (visible && !document.hidden && !reducir.matches) {
        cuadro = requestAnimationFrame(animar);
      } else {
        pintar();
      }
    };

    const medir = () => {
      const densidad = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * densidad));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * densidad));
      const estilos = getComputedStyle(canvas);
      colorPuntos = estilos.getPropertyValue("--text-secondary").trim();
      colorRutas = estilos.getPropertyValue("--badge-primary-text").trim();
      pintar();
    };

    const dimensiones = new ResizeObserver(medir);
    const tema = new MutationObserver(medir);
    const interseccion = new IntersectionObserver(([entrada]) => {
      visible = entrada.isIntersecting;
      sincronizarMovimiento();
    });
    medir();
    dimensiones.observe(canvas);
    interseccion.observe(canvas);
    tema.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    reducir.addEventListener("change", sincronizarMovimiento);
    document.addEventListener("visibilitychange", sincronizarMovimiento);

    return () => {
      cancelAnimationFrame(cuadro);
      dimensiones.disconnect();
      interseccion.disconnect();
      tema.disconnect();
      reducir.removeEventListener("change", sincronizarMovimiento);
      document.removeEventListener("visibilitychange", sincronizarMovimiento);
    };
  }, []);

  return <canvas ref={elemento} aria-hidden="true" className="block size-full" />;
}
