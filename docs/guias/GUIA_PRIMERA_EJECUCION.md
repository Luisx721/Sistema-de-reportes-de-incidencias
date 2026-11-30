# Guía de primera ejecución — Sistema de Reportes de Incidencias UES

**Windows · PowerShell · Base de datos local nueva**

Orden de arranque: **PostgreSQL → API .NET → Angular**.

> Si el sistema ya fue instalado y solo se necesita volver a iniciarlo, utilizar la [guía de reinicio](GUIA_REINICIO.md). No repetir la inicialización de una base existente.

## 1. Preparar el equipo

Instalar las herramientas que todavía no estén disponibles:

- [Git](https://git-scm.com/download/win).
- [Node.js](https://nodejs.org/en/download) 24.x (24.15 o posterior) con npm 11 (versión de referencia: 11.19.0).
- [SDK de .NET 10](https://dotnet.microsoft.com/download/dotnet/10.0).
- [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/) con WSL 2. Si falta WSL, ejecutar `wsl --install` en PowerShell como administrador y reiniciar si se solicita.

Abrir Docker Desktop y esperar a que el motor esté disponible. Verificar en PowerShell:

```powershell
git --version
node --version
npm.cmd --version
dotnet --list-sdks
docker version
```

Si el repositorio aún no está descargado, abrir la carpeta donde se desea guardarlo y ejecutar:

```powershell
git clone https://github.com/Luisx721/Sistema-de-reportes-de-incidencias.git
Set-Location .\Sistema-de-reportes-de-incidencias
```

**Todas las terminales de los pasos siguientes deben estar ubicadas en la raíz del repositorio** (donde se encuentra `package.json`).

## 2. Iniciar PostgreSQL — Terminal 1

```powershell
docker compose -f .\ProyectoBD\docker-compose.yml up -d
docker exec sistema-de-reportes-de-incidencias pg_isready -h 127.0.0.1 -U reportes -d midb
```

Repetir el segundo comando hasta obtener `accepting connections`. Docker ejecuta automáticamente los scripts de `ProyectoBD/sql-init/` al crear el volumen por primera vez.

## 3. Completar la base de datos y crear las cuentas

En la misma terminal, ejecutar el bloque completo. Aplica las migraciones hasta la 010 y se detiene si falla algún comando.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $contenedor = 'sistema-de-reportes-de-incidencias'

    function Aplicar-Sql {
        param([string]$Archivo)
        $destino = "/tmp/$Archivo"
        docker cp ".\db\official\$Archivo" "${contenedor}:$destino"
        if ($LASTEXITCODE -ne 0) { throw "Error al copiar $Archivo" }
        docker exec $contenedor psql -X -v ON_ERROR_STOP=1 -U reportes -d midb -f $destino
        if ($LASTEXITCODE -ne 0) { throw "Error al aplicar $Archivo" }
    }

    Aplicar-Sql '002_rol2_sessions.sql'
    Aplicar-Sql '003_rol2_versions.sql'
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\db\official\solicitar-clave.ps1
    if ($LASTEXITCODE -ne 0) { throw 'Error al crear la cuenta tecnica' }
    Aplicar-Sql '005_dev_catalogs.sql'
    Aplicar-Sql '006_views.sql'
    Aplicar-Sql '007_schema_alignment.sql'
    Aplicar-Sql '008_codigo_seguimiento.sql'
    Aplicar-Sql '009_control_respaldo.sql'
    Aplicar-Sql '010_referencia_ubicacion.sql'

    powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\backend\scripts\Preparar-Pruebas-Locales.ps1
    if ($LASTEXITCODE -ne 0) { throw 'Error al preparar las cuentas' }
}
```

Se solicitarán dos contraseñas de al menos diez caracteres: una para Desarrollo Físico y otra para las demás cuentas nuevas. Guardarlas. Si ocurre un error, revisar qué migraciones se aplicaron antes de continuar; no repetir todo el bloque automáticamente.

| Perfil | Correo | Contraseña |
|---|---|---|
| Desarrollo Físico | `tecnico.dev@local.test` | Primera contraseña |
| Administrador | `admin.dev@local.test` | Segunda contraseña |
| Autoridad | `autoridad.dev@local.test` | Segunda contraseña |
| Jefatura | `jefatura.dev@local.test` | Segunda contraseña |
| Ordenanza | `ordenanza.dev@local.test` | Segunda contraseña |
| Mantenimiento | `mant.dev@local.test` | Segunda contraseña |

## 4. Iniciar la API — Terminal 2

```powershell
$env:ConnectionStrings__Incidencias = 'Host=127.0.0.1;Port=5440;Database=midb;Username=reportes;Password=admin123'
$env:ASPNETCORE_ENVIRONMENT = 'Development'
dotnet run --project .\backend\Incidencias.Api\Incidencias.Api.csproj --no-launch-profile -- --urls http://localhost:5080
```

Mantener abierta la terminal y esperar `Now listening on: http://localhost:5080`. `admin123` es la contraseña de PostgreSQL definida en Docker Compose para una base nueva; si se configuró otra, sustituirla.

Comprobar que [Catálogos](http://localhost:5080/api/catalogos) y [Reportes públicos](http://localhost:5080/api/incidencias/publicas) devuelvan JSON sin errores. Esto verifica la comunicación con la base de datos.

## 5. Iniciar Angular — Terminal 3

```powershell
npm.cmd ci
if ($LASTEXITCODE -eq 0) { npm.cmd start }
```

Mantener abierta la terminal y acceder a [http://localhost:4200/login](http://localhost:4200/login) con alguna de las cuentas creadas.

## 6. Comprobar el funcionamiento

1. Como invitado, [registrar una incidencia](http://localhost:4200/reporte) de categoría **Edificios**, ubicación **Edificio de Prueba - Aula 1**, con una descripción de al menos 20 caracteres y una referencia de ubicación. Guardar el código generado.
2. Iniciar sesión como Desarrollo Físico, abrir el reporte y cambiar su estado a **En proceso**, con una observación de al menos diez caracteres.
3. Consultar el código en [Seguimiento](http://localhost:4200/seguimiento) y confirmar el cambio de estado.

La primera instalación queda comprobada cuando el flujo anterior funciona. Para arranques posteriores, utilizar únicamente la [guía de reinicio](GUIA_REINICIO.md).

> **Errores frecuentes:** si PostgreSQL no inicia, revisar `docker compose -f .\ProyectoBD\docker-compose.yml logs postgres`. Si la API devuelve `28P01`, corregir la contraseña de PostgreSQL. No eliminar volúmenes para resolver errores de arranque.
