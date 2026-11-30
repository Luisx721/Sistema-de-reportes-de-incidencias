BEGIN;

INSERT INTO edificios(e_nombre)
VALUES ('Edificio 1 de Medicina'), ('Edificio 2 de Medicina')
ON CONFLICT (e_nombre) DO NOTHING;

INSERT INTO ubicaciones(id_edificio, ub_nombre, ub_tipo)
SELECT e.id_edificio, 'Acceso principal', 'Exterior'
FROM edificios e
WHERE e.e_nombre IN ('Edificio 1 de Medicina', 'Edificio 2 de Medicina')
  AND NOT EXISTS (
    SELECT 1 FROM ubicaciones u
    WHERE u.id_edificio = e.id_edificio AND u.ub_nombre = 'Acceso principal'
  );

COMMIT;
