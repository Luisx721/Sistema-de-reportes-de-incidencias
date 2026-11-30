BEGIN;

-- Ocultar el edificio de prueba del catálogo y del listado público.
-- Las 14 incidencias y su historial permanecen en la base para consulta interna.
UPDATE ubicaciones SET ub_activo = FALSE
WHERE id_ubicacion = 1 AND id_edificio = 1 AND ub_nombre = 'Aula 1'
  AND EXISTS (SELECT 1 FROM edificios WHERE id_edificio = 1 AND e_nombre = 'Edificio de Prueba');

UPDATE edificios SET e_activo = FALSE
WHERE id_edificio = 1 AND e_nombre = 'Edificio de Prueba';

-- Estas entradas dañadas no tienen incidencias en la base de desarrollo.
-- Mantener las entradas correctas con ids 11 y 12.
DELETE FROM ubicaciones u
WHERE u.id_ubicacion = 4
  AND u.ub_nombre = 'Recepci??n'
  AND u.id_edificio = 6
  AND NOT EXISTS (SELECT 1 FROM incidencias i WHERE i.id_ubicacion = u.id_ubicacion)
  AND EXISTS (SELECT 1 FROM ubicaciones correcta
              WHERE correcta.id_edificio = 6 AND correcta.ub_nombre = 'Recepción');

DELETE FROM ubicaciones u
WHERE u.id_ubicacion = 6
  AND u.ub_nombre = 'Comedor'
  AND u.id_edificio = 9
  AND NOT EXISTS (SELECT 1 FROM incidencias i WHERE i.id_ubicacion = u.id_ubicacion)
  AND EXISTS (SELECT 1 FROM ubicaciones correcta
              WHERE correcta.id_edificio = 25 AND correcta.ub_nombre = 'Comedor');

DELETE FROM edificios e
WHERE e.id_edificio = 9
  AND e.e_nombre = 'Cafeter??a'
  AND NOT EXISTS (SELECT 1 FROM ubicaciones u WHERE u.id_edificio = e.id_edificio);

COMMIT;
