# Interfaz Angular por roles

## Referencias y alcance

La aplicación activa está en `src/app/`. Angular consume la API de `backend/Incidencias.Api/`, desarrollada en .NET 10 y conectada a PostgreSQL 17. La documentación funcional se encuentra en `docs/documentacion/`. El prototipo de `incidencias/` se conserva como referencia histórica.

La presentación local utiliza Angular en `http://localhost:4200` y la API en `http://localhost:5080`. El modo de demostración se utiliza para los recorridos automatizados que trabajan con datos del navegador.

## Capas

- `src/app/domain`: modelos y reglas de competencia, visibilidad y transiciones.
- `src/app/application`: servicios de cuentas, sesión, incidencias, documentos y respaldo, además de los controles de navegación.
- `src/app/infrastructure`: cliente HTTP, configuración de la API y conversión de respuestas a modelos de Angular. También contiene los adaptadores utilizados por el modo demo.
- `src/app/presentation/features`: vistas por funcionalidad, con sus componentes, plantillas HTML y estilos.
- `src/app/presentation/shared`: encabezado, pie de página, estados y notificaciones comunes.

## Recorridos

- **Invitado:** consulta la guía, registra una incidencia con fotografías opcionales, recibe un código de seguimiento, descarga el comprobante PDF y consulta el estado.
- **Reportante en modo demo:** puede consultar los reportes asociados a su cuenta. Los reportes anónimos anteriores conservan su registro original.
- **Jefatura y Ordenanza:** consultan reportes de su área y pueden registrar incidencias en modalidad asistida con una cuenta habilitada. Indicar un vínculo en el formulario público no concede permisos internos.
- **Mantenimiento y Desarrollo Físico:** consultan el panel, filtran incidencias y acceden al expediente según su competencia. En modo API, el servidor valida la modificación y guarda el estado y su observación en PostgreSQL.
- **Desarrollo Físico y Autoridad:** acceden desde la interfaz a informes por fecha de registro y a la descarga del resumen en CSV.
- **Administrador:** gestiona cuentas, categorías y ubicaciones. El respaldo JSON del navegador corresponde a datos locales. Para la base de datos y las fotografías, consultar la [guía de respaldo y restauración](guias/RESPALDO_RESTAURACION.md).

## Decisiones provisionales

- **D-01:** la API comprueba el perfil y la competencia técnica para modificar un caso. La asignación institucional definitiva se rige por la decisión documentada del proyecto.
- **D-02:** el registro asistido utiliza una cuenta interna habilitada y su área. El vínculo declarado por un invitado no habilita esa modalidad.
- **D-03:** desde Recibido se puede pasar a En proceso o Rechazado/Cerrado. Desde En proceso se puede pasar a En espera de materiales/autorización o Resuelto. Desde En espera se vuelve a En proceso. Los estados finales cierran el recorrido.
- **D-04:** la validación de rendimiento con cincuenta usuarios concurrentes requiere su propia evidencia.
- **D-05:** el CSV contiene un resumen por incidencia y utiliza la fecha de registro para el filtro.
- **D-06:** el comprobante se genera en PDF tamaño carta, con espacios para firma y sello. La descarga acredita la generación del archivo.
- **D-07:** el mapa está disponible en la interfaz. Su incorporación al alcance formal depende de la decisión correspondiente.

## Cuentas de prueba

En modo API se utilizan las cuentas de PostgreSQL preparadas según la [guía de primera ejecución](guias/GUIA_PRIMERA_EJECUCION.md). Las contraseñas de las cuentas nuevas se establecen durante la preparación de la base local. El registro público de incidencias admite invitados.

## Ejecución y pruebas

Utilizar Node.js 24, desde la versión 24.15, y npm 11. Para trabajar con los datos de la presentación, iniciar primero PostgreSQL y la API según la [guía de reinicio](guias/GUIA_REINICIO.md).

Desde la raíz del repositorio, instalar las dependencias e iniciar Angular:

```sh
npm ci
npm start
```

Para compilar y ejecutar las pruebas unitarias, utilizar otra terminal:

```sh
npm run build
npm test -- --watch=false
```

Para ejecutar las pruebas de navegador en modo demo:

```sh
npx playwright install chromium
npm run test:e2e
```

Playwright utiliza el puerto 4202 y crea contextos de navegador aislados. Los recorridos verifican, entre otros aspectos, el registro, el seguimiento, el PDF, los permisos, los catálogos, el respaldo local y el panel a 360, 768 y 1920 píxeles. Las pruebas de integración con PostgreSQL se ejecutan por separado.

## Estado de conexión a la API Rol 2

La configuración de `src/app/infrastructure/api-config.ts` utiliza `http://localhost:5080` como dirección predeterminada de la API. Angular obtiene los catálogos de `/api/catalogos` y consulta el seguimiento público en `/api/seguimiento/{code}`.

La API valida la sesión y los permisos de las operaciones protegidas. Las actualizaciones de estado utilizan la versión del expediente para detectar modificaciones concurrentes. PostgreSQL almacena los datos del sistema y la API gestiona el acceso a las fotografías asociadas a cada reporte.