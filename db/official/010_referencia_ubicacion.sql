BEGIN;

ALTER TABLE incidencias
    ADD COLUMN IF NOT EXISTS i_referencia VARCHAR(200);

DROP FUNCTION IF EXISTS fn_registrar_incidencia(
    integer, integer, integer, integer, varchar, varchar, text, varchar, varchar
);

CREATE OR REPLACE FUNCTION fn_registrar_incidencia(
    p_id_usuario          INT,
    p_id_categoria        INT,
    p_id_ubicacion        INT,
    p_id_area_solicitante INT,
    p_reportante_nombre   VARCHAR,
    p_reportante_vinculo  VARCHAR,
    p_descripcion         TEXT,
    p_urgencia            VARCHAR,
    p_modalidad           VARCHAR,
    p_referencia          VARCHAR DEFAULT NULL
) RETURNS TABLE (
    o_id_incidencia INT,
    o_codigo        VARCHAR,
    o_es_duplicado  BOOLEAN
) AS $$
DECLARE
    v_id     INT;
    v_codigo VARCHAR;
BEGIN
    PERFORM pg_advisory_xact_lock(p_id_categoria, p_id_ubicacion);

    SELECT i.id_incidencia, i.i_codigo_seguimiento
      INTO v_id, v_codigo
      FROM incidencias i
     WHERE i.id_categoria = p_id_categoria
       AND i.id_ubicacion = p_id_ubicacion
       AND i.i_estado_actual NOT IN ('Resuelto', 'Rechazado/Cerrado')
     ORDER BY i.i_fecha_creacion
     LIMIT 1;

    IF FOUND THEN
        -- Se conserva el expediente original, incluida su referencia.
        RETURN QUERY SELECT v_id, v_codigo, TRUE;
        RETURN;
    END IF;

    INSERT INTO incidencias (
        id_usuario, id_categoria, id_ubicacion, id_area_solicitante,
        i_reportante_nombre, i_reportante_vinculo, i_descripcion,
        i_urgencia, i_modalidad_origen, i_referencia
    )
    VALUES (
        p_id_usuario, p_id_categoria, p_id_ubicacion, p_id_area_solicitante,
        p_reportante_nombre, p_reportante_vinculo, p_descripcion,
        p_urgencia, p_modalidad, NULLIF(BTRIM(p_referencia), '')
    )
    RETURNING incidencias.id_incidencia, incidencias.i_codigo_seguimiento
         INTO v_id, v_codigo;

    RETURN QUERY SELECT v_id, v_codigo, FALSE;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE VIEW VW_Listado_incidencias AS
SELECT
    i.id_incidencia,
    i.i_codigo_seguimiento,
    i.i_descripcion,
    i.i_urgencia,
    i.i_prioridad,
    i.i_estado_actual,
    i.i_modalidad_origen,
    i.i_fecha_creacion,
    i.i_fecha_actualizacion,
    i.i_fecha_cierre,
    i.id_categoria,
    c.c_nombre AS categoria,
    c.id_area AS id_area_responsable,
    ar.a_nombre AS area_responsable,
    i.id_ubicacion,
    u.ub_nombre AS ubicacion,
    u.ub_tipo AS tipo_ubicacion,
    e.id_edificio,
    e.e_nombre AS edificio,
    i.id_area_solicitante,
    asol.a_nombre AS area_solicitante,
    i.id_usuario,
    us.u_nombre AS usuario_registro,
    i.i_reportante_nombre,
    i.i_reportante_vinculo,
    COALESCE(v.version, 1) AS version, i.i_referencia
FROM incidencias i
JOIN categorias c ON c.id_categoria = i.id_categoria
JOIN areas ar ON ar.id_area = c.id_area
JOIN ubicaciones u ON u.id_ubicacion = i.id_ubicacion
JOIN edificios e ON e.id_edificio = u.id_edificio
LEFT JOIN areas asol ON asol.id_area = i.id_area_solicitante
LEFT JOIN usuarios us ON us.id_usuario = i.id_usuario
LEFT JOIN rol2_incident_versions v ON v.id_incidencia = i.id_incidencia;

COMMIT;