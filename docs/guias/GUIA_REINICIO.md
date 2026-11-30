# Guía de reinicio — Sistema de Reportes de Incidencias UES

**Windows · PowerShell · Sistema previamente instalado**

Orden de arranque: **PostgreSQL → API .NET → Angular**.

Abrir Docker Desktop y esperar a que el motor esté disponible. En cada terminal PowerShell, ubicarse en la raíz del repositorio (donde se encuentra `package.json`).

## 1. Iniciar PostgreSQL — Terminal 1

```powershell
docker compose -f .\ProyectoBD\docker-compose.yml up -d
docker exec sistema-de-reportes-de-incidencias pg_isready -h 127.0.0.1 -U reportes -d midb
```

Repetir el segundo comando hasta obtener `accepting connections`.

## 2. Iniciar la API — Terminal 2

```powershell
$env:ConnectionStrings__Incidencias = 'Host=127.0.0.1;Port=5440;Database=midb;Username=reportes;Password=admin123'
$env:ASPNETCORE_ENVIRONMENT = 'Development'
dotnet run --project .\backend\Incidencias.Api\Incidencias.Api.csproj --no-launch-profile -- --urls http://localhost:5080
```

Mantener abierta la terminal. Si la contraseña de PostgreSQL es distinta de `admin123`, sustituirla. Estas variables deben definirse nuevamente en cada terminal nueva.

Esperar `Now listening on: http://localhost:5080` y comprobar que [Catálogos](http://localhost:5080/api/catalogos) y [Reportes públicos](http://localhost:5080/api/incidencias/publicas) devuelvan JSON sin errores.

## 3. Iniciar Angular — Terminal 3

```powershell
npm.cmd start
```

Mantener abierta la terminal y acceder a [http://localhost:4200/login](http://localhost:4200/login) con las cuentas existentes. Verificar que se pueda consultar un reporte anterior y su fotografía, si la tiene.

## Consideraciones

- En un reinicio normal no se repiten las migraciones, la creación de cuentas ni `npm.cmd ci`. Si se actualizó el proyecto, revisar las migraciones pendientes y reinstalar dependencias si cambiaron.
- Conservar el volumen de PostgreSQL y las carpetas de fotografías y claves de la API. No ejecutar `docker compose down -v` ni eliminar esos datos.
- Para detener el sistema, usar `Ctrl+C` en las terminales de Angular y de la API. PostgreSQL puede mantenerse activo o detenerse con `docker compose -f .\ProyectoBD\docker-compose.yml stop`.
