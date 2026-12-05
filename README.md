# Carpeta Docente UNT

## Entregas y revisión

El ciclo formal incluye hitos de inicio, seguimiento y cierre integral, revisión
conjunta de cada entrega y conservación de las versiones presentadas. Una carga
no resuelve automáticamente las observaciones del Director. El arranque aditivo
y las pruebas se describen en
[el ciclo de la carpeta docente](docs/ciclo-carpeta.md).

## Desarrollo local (Windows)

Instala las dependencias desde la raíz del proyecto.

```powershell
npm install
npm --prefix frontend install
python -m venv backend/.venv
backend/.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
```

Si ya existe `backend/.venv`, reutilízalo.

### Configurar PostgreSQL

Crea una base PostgreSQL y un usuario con permisos para crear y administrar las
tablas de la aplicación. Crea el archivo `backend/.env` y completa la
configuración con los datos de tu instalación.

```dotenv
DATABASE_URL=postgresql+psycopg://USUARIO:CONTRASENA@localhost:5432/carpeta_docente_unt
DATABASE_SCHEMA=carpeta_docente
JWT_SECRET_KEY=
JWT_STORE_ID=
```

- Sustituye el usuario, la contraseña, el host, el puerto y la base por los de
  tu conexión. Si la contraseña contiene caracteres reservados de una URL,
  codifícalos antes de incluirla.
- Para una conexión remota, usa el nombre del servidor cubierto por su
  certificado y agrega `?sslmode=verify-full&sslrootcert=RUTA_CA_PEM` a la URL.
  Usa una ruta absoluta para el certificado CA o una ruta relativa a `backend`.
  El backend exige la verificación del certificado y del nombre del servidor
  para PostgreSQL remoto.
- `DATABASE_SCHEMA` es opcional. Si lo defines, el usuario debe poder utilizar
  ese esquema y crearlo cuando todavía no exista.
- Genera el secreto con `python -c "import secrets; print(secrets.token_hex(32))"`.
  Para `JWT_STORE_ID`, genera un UUID con `python -c "import uuid; print(uuid.uuid4())"`.
  Conserva ambos valores entre reinicios y compártelos entre las réplicas
  que usan la misma base y el mismo esquema.

Inicializa las tablas y el catálogo, y crea el primer administrador. El comando
pide la contraseña sin mostrarla. Desde la raíz del proyecto, ejecuta lo
siguiente y sustituye el correo por el del administrador.

```powershell
Push-Location backend
.venv/Scripts/python.exe -m app.db.inicializar --crear-admin administrador@unitru.edu.pe
Pop-Location
```

Si la base restaurada solo tiene administradores con la antigua contraseña de
demostración, usa un correo libre para crear un administrador con acceso.

### Iniciar la aplicación

```powershell
npm run dev
```

- [Frontend](http://localhost:3000)
- [Estado del backend](http://localhost:8000/api/health)
- [Documentación de la API](http://localhost:8000/docs)

El endpoint de salud informa el motor PostgreSQL activo. El backend inicia
desde su propia carpeta para resolver `.env` y `UPLOAD_DIR`, donde guarda los
documentos. Puedes iniciar los servicios por separado con `npm run dev:front`
y `npm run dev:back`. Usa `Ctrl+C` para detenerlos.

Registra el semestre correspondiente en **Administración → Semestres**. Las
ofertas con evidencia o entregas conservan su catálogo y sus requisitos.
**Administración → Reportes docentes** permite consultar y descargar los
reportes.

### Actualizar o restaurar una base existente

Respalda la base y detén las instancias de versiones anteriores antes de
inicializar esta versión sobre una base compartida. El arranque registra
plantillas oficiales y las versiones anteriores no deben usar el mismo
esquema durante la actualización.

Si restauras un respaldo o reviertes la versión, rota `JWT_SECRET_KEY` y
`JWT_STORE_ID`, y reinicia las instancias antes de reanudar el tráfico. Tras
restaurar un respaldo, vuelve a aplicar los cambios posteriores de contraseñas,
roles y estado de cuentas. Si existen prórrogas vigentes, conserva una versión
que las haga cumplir para recibir entregas.

### Pasar una instalación existente de SQLite a PostgreSQL

El arranque inicializa las tablas y el catálogo. La importación de cuentas y
registros existentes requiere una migración aparte. Conserva una copia de
SQLite y verifica en PostgreSQL las cuentas, sus roles y los registros de la
aplicación antes de redirigir el tráfico. El endpoint de salud comprueba el
arranque del backend.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d0bd777de3425baa7a5f1825f9fc8827d38656be05b8c1fd4712b04cf906eb44 -->

Detén las escrituras en SQLite antes de copiar los datos y registra el momento
del cambio. Si necesitas revertir a una versión compatible con SQLite, detén
primero las escrituras en PostgreSQL y reconcilia las cuentas, los cambios de
rol y los registros creados o modificados desde el cambio.

Copia desde el almacenamiento de PostgreSQL al `UPLOAD_DIR` de la versión
restaurada los archivos guardados mediante `ciclo.cargar` y referenciados por
los registros `Documento` conservados en SQLite, incluidas las versiones
históricas. Conserva las rutas relativas indicadas en `Documento.ruta`. Si ambas
versiones usan el mismo almacenamiento, comprueba los archivos allí. Antes de
reabrir el acceso, verifica que cada archivo referenciado esté disponible y sea
legible en su ruta correspondiente.

Incluye las bajas físicas de `DELETE /asignaciones/{asignacion_id}`. Compara las
asignaciones migradas con las que quedan en PostgreSQL al detener las escrituras,
usando la correspondencia de IDs de la migración si se reasignaron. Para cada
baja confirmada, localiza su carpeta en SQLite mediante `carpetas.asignacion_id`.
En una misma transacción en SQLite, elimina primero sus filas de
`ciclos_carpeta` por `carpeta_id`, luego los demás registros dependientes y la
carpeta, y por último la fila de `asignaciones`. Si no tenía carpeta, elimina
solo la asignación. Antes de reabrir el acceso, verifica que ni las asignaciones
eliminadas ni los ciclos de sus carpetas sigan presentes en SQLite.

<!-- /coderabbit-ai-generated:v1 -->

### Ejecutar las pruebas del backend

Configura `TEST_DATABASE_URL` con una base PostgreSQL dedicada a pruebas y
credenciales exclusivas de ese entorno. El rol de pruebas debe poder crear
esquemas en esa base y carecer de ese permiso en las bases de la aplicación.
La suite crea esquemas temporales con datos ficticios y los elimina al terminar.

```powershell
$env:TEST_DATABASE_URL = 'postgresql+psycopg://USUARIO_QA:CONTRASENA_QA@localhost:5432/carpeta_docente_test'
npm run test:backend
```
