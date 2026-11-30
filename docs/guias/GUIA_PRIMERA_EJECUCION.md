# Guía de primera ejecución — Sistema de Reportes de Incidencias UES

**Windows · PowerShell · Base de datos local nueva**

Orden de arranque: **PostgreSQL → API .NET → Angular**.

> Si el sistema ya está instalado y solo se necesita volver a iniciarlo, utilizar la [guía de reinicio](GUIA_REINICIO.md). La inicialización de esta guía corresponde a una base nueva.

## 1. Preparar el equipo

Instalar las herramientas necesarias:

- [Git](https://git-scm.com/download/win).
- [Node.js](https://nodejs.org/en/download) 24.x, desde la versión 24.15, con npm 11.
- [SDK de .NET 10](https://dotnet.microsoft.com/download/dotnet/10.0) si se ejecutará la API directamente en Windows.
- [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/) con WSL 2. Si falta WSL, ejecutar `wsl --install` en PowerShell como administrador y reiniciar si se solicita.

Abrir Docker Desktop y esperar a que el motor esté disponible. Verificar las herramientas en PowerShell:

```powershell
git --version
node --version
npm.cmd --version
docker version
```

Para el arranque directo de la API, comprobar también el SDK:

```powershell
dotnet --list-sdks
```

Si el repositorio todavía no está descargado:

```powershell
git clone https://github.com/Luisx721/Sistema-de-reportes-de-incidencias.git
Set-Location .\Sistema-de-reportes-de-incidencias
```

Abrir las terminales de los pasos siguientes en la raíz del repositorio, donde se encuentra `package.json`.

## 2. Iniciar PostgreSQL — Terminal 1

```powershell
docker compose -f .\ProyectoBD\docker-compose.yml up -d
docker exec sistema-de-reportes-de-incidencias pg_isready -h 127.0.0.1 -U reportes -d midb
```

Repetir el segundo comando hasta obtener `accepting connections`. Al crear el volumen por primera vez, PostgreSQL ejecuta los scripts de `ProyectoBD/sql-init/`.

## 3. Completar la base de datos y crear las cuentas

En la misma terminal, ejecutar el siguiente bloque para preparar la base hasta la migración 010 y crear las cuentas locales. El script `solicitar-clave.ps1` aplica la semilla 004.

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
    if ($LASTEXITCODE -ne 0) { throw 'Error al preparar la cuenta tecnica' }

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

Se solicitan dos contraseñas de al menos diez caracteres: una para Desarrollo Físico y otra para las demás cuentas nuevas. Las cuentas existentes conservan su contraseña. Si ocurre un error, identificar el último archivo aplicado antes de continuar.

| Perfil | Correo local | Contraseña de una cuenta nueva |
|---|---|---|
| Desarrollo Físico | `tecnico.dev@local.test` | Primera contraseña |
| Administrador | `admin.dev@local.test` | Segunda contraseña |
| Autoridad | `autoridad.dev@local.test` | Segunda contraseña |
| Jefatura | `jefatura.dev@local.test` | Segunda contraseña |
| Ordenanza | `ordenanza.dev@local.test` | Segunda contraseña |
| Mantenimiento | `mant.dev@local.test` | Segunda contraseña |

### Completar el catálogo del mapa — Migraciones 011 a 013

La migración `011_limpiar_ubicaciones_mapa.sql` contiene identificadores propios de la base de desarrollo existente. Desactiva elementos de prueba y elimina determinadas entradas duplicadas mediante condiciones sobre identificadores, nombres y referencias.

Antes de ejecutarla en otra base, abrir `db/official/011_limpiar_ubicaciones_mapa.sql` y comparar sus condiciones con el catálogo local:

```powershell
docker exec sistema-de-reportes-de-incidencias psql -U reportes -d midb -c "SELECT e.id_edificio, e.e_nombre, u.id_ubicacion, u.ub_nombre FROM edificios e LEFT JOIN ubicaciones u USING (id_edificio) ORDER BY e.id_edificio, u.id_ubicacion;"
```

Si los identificadores y las entradas corresponden a la limpieza descrita, aplicar la 011. Si no corresponden, omitir esa limpieza específica y continuar con la 012 y la 013. La 012 incorpora los accesos de los edificios de Medicina. La 013 incorpora ubicaciones de Economía y del Departamento Administrativo Académico.

```powershell
& {
    $archivos = @()
    $aplicar011 = Read-Host 'Aplicar la 011 tras verificar los identificadores? Escribir SI o NO'

    if ($aplicar011 -eq 'SI') {
        $archivos += '011_limpiar_ubicaciones_mapa.sql'
    } elseif ($aplicar011 -ne 'NO') {
        throw 'Respuesta no reconocida. Escribir SI o NO.'
    }

    $archivos += '012_edificios_medicina.sql'
    $archivos += '013_ubicaciones_economia.sql'

    foreach ($archivo in $archivos) {
        docker cp ".\db\official\$archivo" "sistema-de-reportes-de-incidencias:/tmp/$archivo"
        if ($LASTEXITCODE -ne 0) { throw "Error al copiar $archivo" }

        docker exec sistema-de-reportes-de-incidencias psql -X -v ON_ERROR_STOP=1 -U reportes -d midb -f "/tmp/$archivo"
        if ($LASTEXITCODE -ne 0) { throw "Error al aplicar $archivo" }
    }
}
```

## 4. Iniciar la API — Terminal 2

En el equipo de presentación, Smart App Control bloqueó el arranque directo en Windows. Si ya se dispone del contenedor de API configurado, seguir el paso 2 de la [guía de reinicio](GUIA_REINICIO.md).

En una instalación que permita ejecutar .NET 10 directamente en Windows:

```powershell
$env:ConnectionStrings__Incidencias = 'Host=127.0.0.1;Port=5440;Database=midb;Username=reportes;Password=admin123'
$env:ASPNETCORE_ENVIRONMENT = 'Development'
dotnet run --project .\backend\Incidencias.Api\Incidencias.Api.csproj --no-launch-profile -- --urls http://localhost:5080
```

`admin123` es la contraseña de PostgreSQL definida en el Compose del repositorio para una base nueva. Si la instalación utiliza otra, sustituirla en la cadena de conexión. Para el arranque directo, mantener abierta la terminal.

Comprobar que [Catálogos](http://localhost:5080/api/catalogos) y [Reportes públicos](http://localhost:5080/api/incidencias/publicas) devuelvan JSON. En el catálogo, revisar las ubicaciones activas disponibles para la prueba.

## 5. Iniciar Angular — Terminal 3

```powershell
npm.cmd ci
if ($LASTEXITCODE -eq 0) { npm.cmd start }
```

Mantener abierta la terminal. El inicio de sesión está disponible en [http://localhost:4200/login](http://localhost:4200/login).

## 6. Comprobar el funcionamiento

1. Como invitado, abrir [Registrar incidencia](http://localhost:4200/reporte). Elegir la categoría **Edificios** y una ubicación activa que aparezca en el formulario y en `/api/catalogos`. Tras aplicar la 013, puede utilizarse **Aulas de Economía - Aula 3** si figura en el catálogo activo.
2. Ingresar una descripción de al menos 20 caracteres y una referencia de ubicación. Enviar y guardar el código de seguimiento de la incidencia nueva. Si se informa de un duplicado, elegir otra ubicación activa para probar la creación.
3. Iniciar sesión como Desarrollo Físico, abrir el reporte y cambiar su estado a **En proceso** con una observación de al menos diez caracteres.
4. Abrir [Seguimiento](http://localhost:4200/seguimiento), consultar el código y confirmar el cambio de estado.

Para arranques posteriores, utilizar la [guía de reinicio](GUIA_REINICIO.md).

> **Errores frecuentes:** si PostgreSQL no inicia, consultar `docker compose -f .\ProyectoBD\docker-compose.yml logs postgres`. Si la API devuelve `28P01`, revisar la contraseña de PostgreSQL en la cadena de conexión. Conservar los volúmenes y los datos existentes al diagnosticar errores.