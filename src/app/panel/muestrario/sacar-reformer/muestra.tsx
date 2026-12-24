'use client';

import { useState } from 'react';
import { HojaSacar } from '@/app/panel/ajustes/reformers/hojas-reformer';
import { VistaReformers } from '@/app/panel/ajustes/reformers/vista-reformers';
import type { ActionResult } from '@/lib/action-result';
import type { ApartadoFuera, ChoqueSacar, FilaNoCabe, PreviaSacar, ReformerVista, ReformersVista } from '@/lib/equipo/reformers';
import { SOFIA } from '../salon-pago/datos';
import type { ReformerFuera } from '@/lib/booking/reformer-fuera';

/*
 * «¿Sacar de uso el reformer 4?» en cada estado del dibujo (vuelta 2 y grupo F del bloque 10), con lo que las cuentas de
 * prueba no dan solas: cada choque, guardando, el error y cada aviso de después. Detrás, la lista de reformers de muestra
 * (sus interruptores sí llaman al servidor: con ids de muestra, «No encontramos ese reformer.»).
 */

const MIENTRAS = 'Alguien cambió esto mientras lo veías.';
const r = (number: number, label: string, inUse = true, reservas = 0): ReformerVista => ({ id: `muestra-${number}`, number, label, inUse, reservas, marca: `m${number}` });
const salon = (fuera: number[]): ReformersVista => {
  const reformers = [r(1, 'junto a la entrada'), r(2, 'cerca de la entrada'), r(3, 'al centro del salón'), r(4, 'cerca del ventanal', true, 3), r(5, 'junto al ventanal')].map((x) => (fuera.includes(x.number) ? { ...x, inUse: false } : x));
  return { reformers, enUso: reformers.filter((x) => x.inUse).length, siguiente: 6 };
};

const HOY: FilaNoCabe = { bookingId: 'b-hoy', cuando: 'Hoy · 7:00 PM', alumna: 'Renata M.' };
const SAB: FilaNoCabe = { bookingId: 'b-sab', cuando: 'Sáb 12 dic · 9:00 AM', alumna: 'María Fernanda O.' };
const LUN: FilaNoCabe = { bookingId: 'b-lun', cuando: 'Lun 14 dic · 8:00 AM', alumna: 'Paola S.' };
const mas = (n: number) => Array.from({ length: n }, (_, i): FilaNoCabe => ({ bookingId: `b-mas-${i}`, cuando: 'Mar 15 dic · 7:00 PM', alumna: 'Ana S.' }));
/** Sofía Martínez, apartada mientras paga hasta las 9:02 AM (la escena de H8, `p16sal`; T7); con la regla de la lista, «Sofía M.». */
const PAGA: ApartadoFuera = { id: 'h-sofia', alumna: 'Sofía M.', hasta: SOFIA.hasta };
const lista = (pasan: number, noCaben: FilaNoCabe[], o: { lugares?: number; ilimitadas?: number; apartados?: ApartadoFuera[] } = {}): PreviaSacar => ({
  estado: 'lista',
  reservas: pasan + noCaben.length,
  pasan,
  cancelan: noCaben.length,
  ilimitadas: o.ilimitadas ?? 0,
  lugares: o.lugares ?? 4,
  noCaben,
  apartadosFuera: o.apartados ?? [],
  visto: 'muestra',
});

/** Con qué se abre la hoja. `fuera`: los que salen guardados en la lista de atrás. */
const ABRE: Record<string, { previa: PreviaSacar; fuera?: number[] }> = {
  a: { previa: lista(3, []) },
  b: { previa: lista(2, [HOY]) },
  bm: { previa: lista(4, [HOY, { ...SAB, alumna: 'María Fernanda O.' }, ...mas(3)]) },
  bs: { previa: lista(2, [{ ...HOY, alumna: null }]) },
  c: { previa: lista(0, []) },
  d: { previa: { estado: 'unico' }, fuera: [1, 2, 3, 5] },
  h2: { previa: { estado: 'fuera' }, fuera: [4] },
  'una-cabe': { previa: lista(1, []) },
  'una-dos': { previa: lista(1, [], { lugares: 1 }), fuera: [1, 2, 3] },
  'una-pasa': { previa: lista(1, [HOY]) },
  'una-cero': { previa: lista(0, [HOY]) },
  'ili-una': { previa: lista(2, [HOY], { ilimitadas: 1 }) },
  'ili-todas': { previa: lista(4, [HOY, SAB, ...mas(3)], { ilimitadas: 5 }) },
  'ili-mezcla': { previa: lista(4, [HOY, SAB, ...mas(3)], { ilimitadas: 3 }) },
  // T7: el lugar apartado mientras paga que no cabe en otro reformer, al final de la lista (con una que no cabe, con
  // «y 3 más» y con todas las reservas cabiendo).
  pago: { previa: lista(2, [HOY], { apartados: [PAGA] }) },
  'pago-mas': { previa: lista(4, [HOY, SAB, ...mas(3)], { apartados: [PAGA] }) },
  'pago-caben': { previa: lista(3, [], { apartados: [PAGA] }) },
  'pago-sin-nombre': { previa: lista(2, [{ ...HOY, alumna: null }], { apartados: [{ ...PAGA, alumna: null }] }) },
};

/** Lo que contesta «Sí, sacarlo…»: un choque (con la vista previa de ahora), guardando, sin internet o el aviso de después. */
const CHOQUES: Record<string, { previa: PreviaSacar; mensaje: string; fuera?: number[] }> = {
  h: { previa: lista(1, [HOY, LUN]), mensaje: MIENTRAS },
  entraron: { previa: lista(2, [HOY, LUN, ...mas(1)]), mensaje: MIENTRAS },
  caben: { previa: lista(2, []), mensaje: MIENTRAS },
  ninguna: { previa: lista(0, []), mensaje: MIENTRAS },
  lugares: { previa: lista(2, [HOY], { lugares: 3 }), mensaje: MIENTRAS },
  otras: { previa: lista(2, [LUN]), mensaje: MIENTRAS },
  fuera: { previa: { estado: 'fuera' }, mensaje: 'Alguien más ya lo sacó de uso.', fuera: [4] },
};
const LISTOS: Record<string, [number, number]> = { ga: [3, 0], gb: [2, 1], gc: [0, 0], pasa1: [1, 0], cancela1: [0, 1], cancela3: [0, 3], mixto12: [1, 2], mixto11: [1, 1] };

export function MuestraSacarReformer({ estado, contesta }: { estado: string; contesta: string | null }) {
  const abre = ABRE[estado] ?? ABRE.a;
  const [vista, setVista] = useState(() => salon(abre.fuera ?? []));
  const [open, setOpen] = useState(true);
  const sacar = async (): Promise<ActionResult<ReformerFuera & { marca: string }>> => {
    if (contesta === 'espera') return new Promise(() => {});
    if (contesta === 'red') throw new Error('sin red');
    const choque = contesta ? CHOQUES[contesta] : undefined;
    if (choque) {
      const actual: ChoqueSacar = { vista: salon(choque.fuera ?? []), previa: choque.previa };
      return { ok: false, code: 'conflict', message: choque.mensaje, actual };
    }
    const [movidas, canceladas] = LISTOS[contesta ?? ''] ?? [3, 0];
    return { ok: true, data: { movidas, canceladas, ofertasMovidas: 0, ofertasEsperando: 0, marca: 'm4' } };
  };
  return (
    <>
      <VistaReformers vista={vista} />
      <HojaSacar reformer={vista.reformers[3]} previa={abre.previa} open={open} onOpenChange={setOpen} alChocar={setVista} sacar={sacar} />
    </>
  );
}
