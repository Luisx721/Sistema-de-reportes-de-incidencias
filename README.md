<h1 align="center">Sistema de Reportes de Incidencias UES</h1>

<p align="center">
  Plataforma web para el registro, seguimiento y gestión de incidencias de la Universidad de El Salvador.
</p>

<p align="center">
  <img alt="Angular 22" src="https://img.shields.io/badge/Angular-22-DD0031?style=flat-square&amp;logo=angular&amp;logoColor=white">
  <img alt=".NET 10" src="https://img.shields.io/badge/.NET-10-512BD4?style=flat-square&amp;logo=dotnet&amp;logoColor=white">
  <img alt="PostgreSQL 17" src="https://img.shields.io/badge/PostgreSQL-17-4169E1?style=flat-square&amp;logo=postgresql&amp;logoColor=white">
  <img alt="Docker" src="https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&amp;logo=docker&amp;logoColor=white">
</p>

<p align="center">
  <a href="#funcionalidades">Funcionalidades</a> ·
  <a href="#puesta-en-marcha">Puesta en marcha</a> ·
  <a href="#estructura-del-proyecto">Estructura</a> ·
  <a href="#pruebas">Pruebas</a> ·
  <a href="#documentación">Documentación</a>
</p>

---

## Descripción

El sistema centraliza los reportes relacionados con la infraestructura y los servicios de la UES. Facilita la comunicación entre la comunidad universitaria y las unidades responsables de su atención, permitiendo registrar incidencias, dar seguimiento a su resolución y mantener un historial de las acciones realizadas.

## Funcionalidades

- Registro de incidencias con ubicación y evidencias fotográficas.
- Seguimiento público mediante códigos únicos.
- Autenticación y control de acceso según perfiles de usuario.
- Gestión de expedientes, estados, prioridades e historial de cambios.
- Administración de usuarios y catálogos.
- Generación de comprobantes e informes, respaldo y restauración de datos.

**Perfiles de acceso:** Administrador, Autoridad, Jefatura, Ordenanza, Mantenimiento y Desarrollo Físico. Los invitados pueden registrar incidencias y consultar su seguimiento sin iniciar sesión.

## Arquitectura

```mermaid
flowchart LR
    A[Angular 22] <-->|HTTP / JSON| B[API REST .NET 10]
    B <-->|SQL| C[(PostgreSQL 17)]
```

El frontend consume la API REST, que centraliza las reglas de negocio, la autorización y el acceso a la base de datos. PostgreSQL se ejecuta mediante Docker Compose en el entorno local.

## Puesta en marcha

### Requisitos

| Herramienta | Versión o configuración |
|---|---|
| [Git](https://git-scm.com/downloads) | Para descargar el repositorio |
| [Node.js](https://nodejs.org/en/download) y npm | Node.js 24.x (desde 24.15) y npm 11 |
| [SDK de .NET](https://dotnet.microsoft.com/download/dotnet/10.0) | 10.0 |
| [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/) | Con WSL 2 en Windows |

### Guías de ejecución (Windows)

El orden de arranque es **PostgreSQL → API .NET → Angular**.

| Guía | Cuándo utilizarla |
|---|---|
| [**Primera ejecución**](docs/guias/GUIA_PRIMERA_EJECUCION.md) | Instalación inicial, migraciones, cuentas y verificación del sistema. |
| [**Reinicio del sistema**](docs/guias/GUIA_REINICIO.md) | Cuando el proyecto ya está configurado y solo necesita volver a iniciarse. |

### Servicios locales

| Servicio | Dirección |
|---|---|
| Aplicación web | [http://localhost:4200](http://localhost:4200) |
| API REST | [http://localhost:5080](http://localhost:5080/health) |
| PostgreSQL | `localhost:5440` |
| pgAdmin | [http://localhost:5052](http://localhost:5052) |

> [!IMPORTANT]
> En un reinicio normal no es necesario repetir las migraciones ni crear nuevamente las cuentas. Conservar el volumen de PostgreSQL y las carpetas persistentes del backend.

## Estructura del proyecto

```text
.
├── src/app/                # Aplicación Angular
├── backend/
│   ├── Incidencias.Api/     # API REST
│   ├── Incidencias.Domain/  # Entidades y reglas de negocio
│   ├── Incidencias.Application/    # Lógica de aplicación
│   ├── Incidencias.Infrastructure/ # Persistencia e infraestructura
│   ├── Incidencias.Domain.Tests/   # Pruebas del backend
│   └── scripts/            # Preparación y verificación local
├── ProyectoBD/             # Docker Compose e inicialización SQL
├── db/official/            # Migraciones SQL
├── docs/                   # Guías y contrato de la API
├── tests/e2e/              # Pruebas de navegador
└── incidencias/            # Prototipo histórico
```

## Pruebas

Ejecutar desde la raíz del repositorio, con las dependencias instaladas.

**Frontend (compilación y pruebas unitarias):**

```powershell
npm.cmd run build
npm.cmd test -- --watch=false
```

**Pruebas de navegador (Playwright):**

```powershell
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

**Pruebas del backend:**

```powershell
dotnet run --project .\backend\Incidencias.Domain.Tests
```

Las pruebas de Playwright actuales utilizan el modo simulado. Para comprobar la integración con PostgreSQL, configurar `INCIDENCIAS_DB` apuntando a una base de pruebas y seguir las [instrucciones del backend](docs/guias/INSTRUCCIONES_ROL_2.md).

## Documentación

| Recurso | Contenido |
|---|---|
| [Instrucciones del backend](docs/guias/INSTRUCCIONES_ROL_2.md) | Configuración, migraciones y pruebas de integración. |
| [Contrato OpenAPI](docs/api/openapi.json) | Especificación de los endpoints de la API REST. |

> [!NOTE]
> Las contraseñas y cadenas de conexión que contengan credenciales deben mantenerse fuera del control de versiones.

---

<p align="center"><strong>Universidad de El Salvador · Sistema de Reportes de Incidencias</strong></p>