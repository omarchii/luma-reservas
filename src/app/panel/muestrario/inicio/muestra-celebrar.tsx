'use client';

import type { CoachView } from '@/lib/alumna/horario';
import { studioDate } from '@/lib/booking/time';
import type { Celebrar } from '@/lib/equipo/inicio/celebrar';
import { hrefDeClase } from '@/lib/equipo/inicio/enlaces';
import type { Quien } from '@/lib/equipo/inicio/saludo';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { VistaCelebrar } from '../../inicio/celebrar';

const JOSE: CoachView = { id: 'jose', name: 'José', short: 'José', first: 'José', photo: null };
const MARY: CoachView = { id: 'mary', name: 'Mary Tere', short: 'Mary Tere', first: 'Mary', photo: '/reservas/estudio-arcos.webp' };
// Como si Clases y la ficha de la alumna ya existieran: si no, sus botones no salen.
const DESTINOS = { clase: hrefDeClase, ficha: (id: string) => `/panel/alumnas/${id}` };

/** «Para celebrar hoy» con datos armados: las cuatro del dibujo, una sola, o muchas con nombres largos, repetidos y fotos, dos señas a la vez (María y Sol) y una clase que ya terminó (Paz). */
export function MuestraCelebrar({ cuales, quien, permisos, ahora }: { cuales: 'cuatro' | 'una' | 'muchas'; quien: Quien; permisos: PermissionKey[]; ahora: Date }) {
  const una = (id: string, name: string, lastName: string, sena: Celebrar['sena'], numero: number | null, time: string | null, mas: { image?: string; coach?: CoachView; telefono?: string | null; tambien?: Celebrar['tambien']; terminada?: boolean } = {}): Celebrar => ({
    alumna: { id, name, lastName, image: mas.image ?? null },
    sena,
    tambien: mas.tambien ?? null,
    numero,
    clase: time ? { id: `clase-${time}`, localDate: studioDate(ahora), time, startsAt: ahora, terminada: mas.terminada ?? false, coach: mas.coach ?? JOSE } : null,
    telefono: mas.telefono === undefined ? '+52 998 640 2218' : mas.telefono,
  });
  const cuatro = [
    una('1', 'Regina', 'Canul', 'primera', 1, '09:00'),
    una('2', 'Sofía', 'Herrera', 'meta', 25, '09:00'),
    una('3', 'Valentina', 'Góngora', 'cumple', 7, '10:00', { coach: MARY }),
    una('4', 'Gabriela', 'Pat', 'cumple', null, null),
  ];
  const muchas = [
    cuatro[0],
    una('5', 'Regina', 'Ríos', 'meta', 100, '10:00', { image: '/reservas/estudio-arcos.webp' }),
    una('6', 'María de los Ángeles', 'Hernández', 'cumple', 1, '12:00', { tambien: 'primera' }),
    una('7', 'Maximilianagabriela', 'Peraza', 'primera', 1, '13:00'),
    cuatro[2],
    una('8', 'Sol', 'Uc', 'cumple', 100, '20:00', { tambien: 'meta' }),
    una('10', 'Paz', 'Cen', 'meta', 50, '21:00', { terminada: true }),
    cuatro[3],
    una('9', 'Itzel', 'Dzul', 'cumple', null, null, { telefono: null }),
  ];
  const datos = { cuatro, una: cuatro.slice(0, 1), muchas }[cuales].filter((x) => quien !== 'coach' || x.clase);
  return <VistaCelebrar datos={datos} quien={quien} permisos={permisos} ahora={ahora} destinos={DESTINOS} />;
}
