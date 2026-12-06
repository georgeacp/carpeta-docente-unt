# Interfaz de Carpeta Docente

## Dirección

Aplicación de trabajo académico para docentes, Directores de Escuela y administradores. La interfaz prioriza localizar el curso, entender el estado documental y continuar una tarea. Modo Operate de Impeccable; variación 3/10, movimiento 3/10 y densidad 5/10.

## Lenguaje visual

- Acento primario índigo (`#5750f1` / `#3c35d8` en claro; texto de acento `#a5b4fc` sobre superficies oscuras) para selección, foco y acciones; colores semánticos translúcidos reservados para resultados, estados y observaciones.
- Superficies neutras zinc/grafito en modo claro (`#ffffff` / `#f4f4f5`) y oscuro (`#09090b` / `#171718` / `#27272a`) con la misma jerarquía; tokens compartidos en `frontend/src/app/globals.css`, `frontend/src/app/css/default.css` y `frontend/src/app/css/dark.css`.
- Una familia sans, títulos de 24–28 px, texto de interfaz de 14–16 px y datos con cifras tabulares.
- Resúmenes sin tarjetas individuales. Cursos en filas con estado, avance y acceso. Contenedores solo para agrupar una tarea o colección.
- Tablas unificadas dentro de tarjeta con barra de cabecera sombreada (`bg-background-gray-secondary_alt`), divisores horizontales finos entre filas, jerarquía de dos líneas en la columna principal, píldoras de estado y acciones compactas con tooltip a la derecha.
- Escudo existente y nombres reales de la institución. Sin retratos de ejemplo, avisos ficticios de pagos, ornamentos geométricos ni afirmaciones de oficialidad del prototipo.

## Interacción

- Estados explícitos de carga, vacío y error; el fallo de conexión ofrece un reintento.
- Navegación lateral en escritorio y panel accesible en móvil. Acceso directo al contenido mediante teclado.
- Transiciones breves para controles, progreso documental y accesos rápidos. Sin entradas escalonadas ni animación del ancho del menú.
- Respetar `prefers-reduced-motion`; mantener el contenido legible sin movimiento.
- Lenguaje de dominio de `GLOSSARY.md`. Los códigos de requisitos no aparecen en controles de uso diario.
- El acceso usa credenciales institucionales sin valores precargados. Las cuentas ficticias se utilizan en pruebas automatizadas.

## Verificación

Las correcciones incrementales de perfil, administración y revisión cuentan con recorridos en `tests/e2e/impeccable.cjs`, capturas y reflujo en `tests/e2e/impeccable-visual.cjs` y el ciclo completo en `tests/e2e/ciclo.cjs`. Todos utilizan exclusivamente los puertos principales 3000/8000. Para el ciclo con escrituras, `backend/tests/visual_app.py` ofrece registros en un esquema de pruebas de PostgreSQL y el recorrido verifica su marca antes de escribir. Véase `docs/quality/impeccable.md`.

`tests/e2e/interfaz.cjs` comprueba las vistas por rol, escritorio y móvil, filtros, tema oscuro, movimiento reducido y estados de carga fallida y vacío. Usa `UI_QA_FRONTEND` para una instancia local y `UI_QA_ARTIFACTS` para guardar capturas; no sube documentos ni emite decisiones académicas.
