# Guía de reinicio — Sistema de Reportes de Incidencias UES

**Windows · PowerShell · Sistema previamente instalado**

Orden de arranque: **PostgreSQL → API .NET → Angular**.

Abrir Docker Desktop y esperar a que el motor esté disponible. En cada terminal de PowerShell, ubicarse en la raíz del repositorio, donde se encuentra `package.json`.

## 1. Iniciar PostgreSQL — Terminal 1

```powershell
docker compose -f .\ProyectoBD\docker-compose.yml up -d
docker exec sistema-de-reportes-de-incidencias pg_isready -h 127.0.0.1 -U reportes -d midb
```

Repetir el segundo comando hasta obtener `accepting connections`.

## 2. Iniciar la API — Terminal 2

### Equipo de presentación: API en Docker

En el equipo de presentación, Smart App Control bloqueó el arranque directo de la API en Windows. Para reiniciar el sistema se utiliza el contenedor de API ya configurado. El Compose de `ProyectoBD` inicia PostgreSQL y pgAdmin. La API se arranca por separado.

Listar los contenedores existentes:

```powershell
docker ps -a --format "table {{.Names}}\t{{.Image}}\t{{.Ports}}\t{{.Status}}"
```

Localizar el contenedor de la API por su nombre, imagen y configuración de puertos. Si aparece detenido, introducir su nombre exacto para iniciarlo:

```powershell
$contenedorApi = Read-Host 'Nombre del contenedor existente de la API'
docker start $contenedorApi
if ($LASTEXITCODE -eq 0) { docker logs --tail 30 $contenedorApi }
```

Si el contenedor ya está en ejecución, continuar con la comprobación HTTP. La terminal puede cerrarse después de `docker start`; el contenedor continúa ejecutándose.

Si la API no aparece en `docker ps -a`, recuperar la configuración utilizada para crear su contenedor en ese equipo. El repositorio revisado incluye el Compose de PostgreSQL y pgAdmin, pero no incluye un Dockerfile ni un servicio Compose que permita recrear la API con la configuración de presentación.

### Alternativa: API directa en Windows

En un equipo con el SDK de .NET 10 que permita la ejecución directa, iniciar la API desde la raíz del repositorio:

```powershell
$env:ConnectionStrings__Incidencias = 'Host=127.0.0.1;Port=5440;Database=midb;Username=reportes;Password=admin123'
$env:ASPNETCORE_ENVIRONMENT = 'Development'
dotnet run --project .\backend\Incidencias.Api\Incidencias.Api.csproj --no-launch-profile -- --urls http://localhost:5080
```

Si la instalación utiliza otra contraseña para PostgreSQL, sustituirla en la cadena de conexión. Estas variables corresponden a la terminal actual. Mantenerla abierta mientras se utiliza la API. Elegir un solo método de arranque para el puerto 5080.

### Comprobar la API

Abrir las dos direcciones y comprobar que devuelvan JSON:

- [Catálogos](http://localhost:5080/api/catalogos).
- [Reportes públicos](http://localhost:5080/api/incidencias/publicas).

## 3. Iniciar Angular — Terminal 3

```powershell
npm.cmd start
```

Mantener abierta la terminal. Acceder a [http://localhost:4200/login](http://localhost:4200/login) con una cuenta existente. Comprobar que se pueda consultar un reporte anterior y abrir su fotografía, si la tiene.

## Consideraciones

- En un reinicio normal se conservan las migraciones, las cuentas y las dependencias ya instaladas. Si se actualizó el repositorio, revisar las migraciones pendientes y los cambios de dependencias.
- Conservar el volumen de PostgreSQL y las carpetas de fotografías y claves de la API. `docker compose down -v` elimina volúmenes y no forma parte del reinicio.
- Para detener Angular o la API ejecutada directamente en Windows, usar `Ctrl+C` en la terminal correspondiente.
- Para detener la API ejecutada en Docker, usar `docker stop` seguido del nombre de su contenedor.
- PostgreSQL puede mantenerse activo. Para detener los servicios de su Compose, ejecutar `docker compose -f .\ProyectoBD\docker-compose.yml stop`.