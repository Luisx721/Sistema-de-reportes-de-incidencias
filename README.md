# Sistema de Reportes de Incidencias UES

Sistema de reportes de incidencias de la UES con interfaces por rol en Angular, una API en .NET 10 y PostgreSQL 17.

## Ejecutar el sistema en localhost

La presentación utiliza Angular, la API de .NET 10 y PostgreSQL 17.

1. Seguí las [instrucciones del backend](docs/guias/INSTRUCCIONES_ROL_2.md) para preparar PostgreSQL 17 e iniciar la API en `http://localhost:5080`.
2. Comprobá que `http://localhost:5080/api/catalogos` muestre las categorías y ubicaciones. Dejá la API en ejecución.
3. En otra terminal, desde la raíz del repositorio, ejecutá estos comandos con Node.js 24.15 o una versión posterior de la serie 24 y npm 11:

   ```sh
   npm ci
   npm start
   ```

4. Abrí `http://localhost:4200`. Desde **Cómo reportar** podés consultar las categorías activas y sus unidades responsables.

## Organización y cuentas de prueba

Consulta [Implementación Angular](docs/IMPLEMENTACION_ANGULAR.md) para la estructura por capas, las credenciales ficticias, los recorridos y las reglas provisionales pendientes de validación en el documento final.

## Verificar

```sh
npm run build
npm test -- --watch=false
npx playwright install chromium
npm run test:e2e
```
`npm run build` compila el frontend y `npm test -- --watch=false` ejecuta las pruebas unitarias una sola vez. `npm run test:e2e` ejecuta los recorridos de Playwright en modo demo con datos locales del navegador. La presentación utiliza el modo conectado a la API y a PostgreSQL.

La aplicación Angular consume la API de `backend/Incidencias.Api/`, desarrollada en .NET 10 y conectada a PostgreSQL 17. El modo de demostración utiliza almacenamiento local del navegador.

Para levantar la base de datos, iniciar la API y ejecutar las pruebas, consultá las [instrucciones del backend](docs/guias/INSTRUCCIONES_ROL_2.md). El [contrato OpenAPI](docs/api/openapi.json) documenta las rutas disponibles.

El prototipo anterior se conserva en `incidencias/` como referencia histórica. La aplicación activa está en `src/app/`.
