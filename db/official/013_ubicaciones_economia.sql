BEGIN;

INSERT INTO edificios(e_nombre)
VALUES ('Departamento de Economía'), ('Aulas de Economía'), ('Departamento Administrativo Académico')
ON CONFLICT (e_nombre) DO NOTHING;

INSERT INTO ubicaciones(id_edificio, ub_nombre, ub_tipo)
SELECT e.id_edificio, lugares.ubicacion, lugares.tipo
FROM (VALUES
    ('Departamento de Economía', 'Acceso principal', 'Exterior'),
    ('Aulas de Economía', 'Aula 3', 'Interior'),
    ('Departamento Administrativo Académico', 'Acceso principal', 'Exterior')
) AS lugares(edificio, ubicacion, tipo)
JOIN edificios e ON e.e_nombre = lugares.edificio
WHERE NOT EXISTS (
    SELECT 1 FROM ubicaciones u
    WHERE u.id_edificio = e.id_edificio AND u.ub_nombre = lugares.ubicacion
);

COMMIT;
