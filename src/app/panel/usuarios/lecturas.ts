import 'server-only';
import { cache } from 'react';
import { getAllRoleTemplates } from '@/lib/permissions/service';
import { listarPuestos } from '@/lib/puestos/leer';

/**
 * Lo que leen a la vez la cuenta de una persona y la lista de Permisos que va detrás de su hoja: una sola vez por petición
 * (`cache` de React, por la misma base). Fuera de una petición del servidor (las pruebas) lee cada vez.
 */
export const listarPuestosUnaVez = cache(listarPuestos);
export const plantillasUnaVez = cache(getAllRoleTemplates);
