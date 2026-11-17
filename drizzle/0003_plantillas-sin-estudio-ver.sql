-- Recepción y coaches ya no traen "Ver los datos del estudio" al crear a alguien (2026-11-17).
-- Solo cambia la plantilla: las cuentas ya creadas conservan sus permisos.
DELETE FROM "role_template" WHERE "role" IN ('recepcion', 'coach') AND "permission_key" = 'estudio.ver';
