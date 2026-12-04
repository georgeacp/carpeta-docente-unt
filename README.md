# Carpeta Docente UNT

## Entregas y revisión

El ciclo formal incluye hitos de inicio, seguimiento y cierre integral, revisión
conjunta de cada entrega y conservación de las versiones presentadas. Una carga
no resuelve automáticamente las observaciones del Director. La configuración
demostrativa, el arranque aditivo y las pruebas se describen en
`docs/ciclo-carpeta.md`.

Las pruebas del backend se ejecutan desde la raíz con `npm run test:backend`.

## Desarrollo local (Windows)

El frontend usa Next.js y el backend usa FastAPI. Para ejecutar ambos desde una sola terminal, instala las dependencias desde la raíz del proyecto:

```powershell
npm install
npm --prefix frontend install
python -m venv backend/.venv
backend/.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
```

La creación del entorno virtual solo es necesaria si `backend/.venv` todavía no existe. Si ya tienes las dependencias instaladas, puedes omitir su instalación.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f7631684de84fd46a4487f5b68b33b5af79bf558ff71759fd43c2fed37b27b28 -->

Para probar el acceso rápido con cuentas ficticias, configura `DATABASE_URL=sqlite:///:memory:` y `SEED_DEMO_DATA=true` en `backend/.env`. La base de demostración se pierde al reiniciar. Las bases persistentes, incluidas las locales, requieren una `JWT_SECRET_KEY` propia de al menos 32 bytes y no habilitan el acceso demo.

Para iniciar ambos servicios desde la raíz:

<!-- /coderabbit-ai-generated:v1 -->

```powershell
npm run dev
```

- Frontend: http://localhost:3000
- Backend: http://localhost:8000
- Documentación de la API: http://localhost:8000/docs

Los logs se identifican con `FRONT` y `BACK`. Usa `Ctrl+C` para detener ambos servicios. Si uno termina, también se detiene el otro.

También puedes ejecutar cada servicio por separado desde la raíz:

```powershell
npm run dev:front
npm run dev:back
```

El backend se ejecuta dentro de su carpeta para conservar las rutas de `.env`, almacenamiento y base de datos local.

## Base de datos en Aiven

1. En el proyecto **geocast**, abre el servicio PostgreSQL **ludo** y selecciona la base `carpeta-docente-unt` en la información de conexión. Copia el URI de esa base en `backend/.env` y usa el controlador `postgresql+psycopg`. El URI de la consola ya codifica la contraseña para su uso en una URL. [Conexión a PostgreSQL en Aiven](https://aiven.io/docs/products/postgresql/howto/connect-python)
2. Descarga el certificado CA del proyecto de Aiven como `backend/aiven-ca.pem` y guarda la configuración en `backend/.env`. Usa el nombre del servidor que figura en el URI de Aiven. El backend exige `sslmode=verify-full` para PostgreSQL remoto, que comprueba la cadena del certificado y el nombre del servidor. [Certificados TLS de Aiven](https://aiven.io/docs/platform/concepts/tls-ssl-certificates)

   ```dotenv
   DATABASE_URL=postgresql+psycopg://USUARIO:CONTRASEÑA@ludo-geocast.f.aivencloud.com:11807/carpeta-docente-unt?sslmode=verify-full&sslrootcert=aiven-ca.pem
   DATABASE_SCHEMA=carpeta_docente
   JWT_SECRET_KEY=
   SEED_DEMO_DATA=false
   ```

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:14b5097a989a7f947456eba6bae3ccb7b1253a6e4855edf1111138246f68ee7b -->

   Antes de iniciar la aplicación, genera un secreto con `python -c "import secrets; print(secrets.token_hex(32))"` y guarda el resultado en `JWT_SECRET_KEY` dentro de `backend/.env`. Al salir del modo demo, usa un secreto nuevo para invalidar también los tokens emitidos antes del cambio.

   Fuera de la demo, configura también `JWT_STORE_ID` en `backend/.env`. Genera un UUID con `python -c "import uuid; print(uuid.uuid4())"` para cada base y esquema. Conserva ese valor entre reinicios y compártelo entre las réplicas que usan el mismo almacén. Al actualizar desde la versión anterior (con control `tv` por usuario en `sesiones_usuario`), los usuarios deben volver a iniciar sesión; evita despliegues mixtos con verificadores de versiones anteriores que no validan la versión de sesión. Ante cualquier reversión de versión o restauración de respaldo de base de datos, rota `JWT_SECRET_KEY` y `JWT_STORE_ID` y luego reinicia todas las instancias antes de reanudar el tráfico para impedir que tokens revocados o previos vuelvan a aceptarse. Si restauras un respaldo, antes de reanudar el tráfico restablece las contraseñas que se cambiaron después de que se hizo ese respaldo, vuelve a desactivar las cuentas desactivadas desde entonces y aplica los cambios de rol posteriores al respaldo. No reanudes envíos de entregas en una versión anterior que ignore `prorrogas_hito` mientras existan prórrogas vigentes.

<!-- /coderabbit-ai-generated:v1 -->

   Las tablas de la aplicación se crean en el esquema privado `carpeta_docente`. Los documentos se guardan en el directorio del backend definido por `UPLOAD_DIR`.

3. Inicializa las tablas y el catálogo, y crea el primer administrador. El comando pide la contraseña sin mostrarla. Si migraste una base que solo tiene cuentas administrativas con la contraseña demo, usa un correo libre para crear un administrador con acceso. Si la conexión con un PostgreSQL local falla, el comando se detiene antes de escribir en la base de respaldo. Antes de ejecutar este comando o iniciar esta versión sobre una base compartida, detén las instancias de versiones anteriores y respalda la base de datos: la migración registra plantillas oficiales en `plantilla_secciones` y no admite coexistencia con versiones previas ni reversión solo del binario.

   ```powershell
   cd backend
   .venv/Scripts/python.exe -m app.db.inicializar --crear-admin correo@unitru.edu.pe
   ```

4. Inicia la instancia principal. Comprueba que `http://localhost:8000/api/health` muestre `PostgreSQL (Aiven)`. Registra el semestre `2026-II` e ingresa sus fechas en **Administración → Semestres** para usar los formatos de las semanas 01 a 08. Las ofertas con evidencia o entregas conservan su catálogo y sus requisitos. **Administración → Reportes docentes** ofrece las vistas y las descargas correspondientes.

## Skills del proyecto

Las skills compartidas se versionan en `.agents/skills/` y sus fuentes se
registran en `skills-lock.json`:

- `impeccable`: diseño y revisión de interfaces con `PRODUCT.md` y `DESIGN.md`.
- `web-design-guidelines`: revisión de accesibilidad y buenas prácticas de UI.

La configuración de agentes y su integración con GitHub Issues se describen
en `AGENTS.md` y `docs/agents/`.
