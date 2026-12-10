import type { ReformerFuera } from '@/lib/booking/reformer-fuera';
import type { ReformerVista, ReformersVista } from '@/lib/equipo/reformers';

/*
 * Los reformers en la pantalla (spec del panel, sección 9; dibujo: bloque 3, `reformers`, p3-linea.js:147-166). Puro: lo
 * usan la vista y las hojas. Los textos que repite del servidor se comparan con los suyos en la prueba (no se importan:
 * `reformers.ts` lee la base y no entra al navegador).
 */

/** Igual a `LUGAR_MAX` y `ULTIMO_EN_USO` de `src/lib/equipo/reformers.ts` (tests/ajustes-reformers.test.ts lo revisa). */
export const LUGAR_MAX = 40;
export const ULTIMO_EN_USO = 'Es el único reformer en uso: sin él, las clases se quedarían sin lugares.';
/** El ejemplo del campo al agregar uno (`RF6`, p3-linea.js:147). */
export const EJEMPLO_LUGAR = 'junto al espejo';
export const TEXTO_LISTO_NOMBRE = 'Listo. Ya se ve así al elegir lugar.';

/**
 * Las dos tarjetas (.b3-dos, p3-linea.css:138): lado a lado en computadora si cada una tiene 300 px de letra normal; con
 * el menú abierto a 1024 y la letra «Más grande» no caben sin partir cada renglón, y van una sobre otra.
 */
export const DOS_TARJETAS = 'grid gap-4 lg:grid-cols-[repeat(auto-fit,minmax(min(100%,18.75rem),1fr))] lg:items-start lg:gap-5';

export type Boton = { texto: string; apagado: boolean };

export const conMayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** «5 en uso» o «4 en uso · 1 guardado» (`b3-sal-p`, p3-linea.js:163). */
export function resumenSalon(v: Pick<ReformersVista, 'reformers' | 'enUso'>): string {
  const fuera = v.reformers.length - v.enUso;
  return fuera === 0 ? `${v.enUso} en uso` : `${v.enUso} en uso · ${fuera} ${fuera === 1 ? 'guardado' : 'guardados'}`;
}

/** Debajo de «Reformer 4»: dónde está y, si está fuera de uso, «guardado» (p3-linea.js:164). */
export const detalleReformer = (r: Pick<ReformerVista, 'label' | 'inUse'>) => `${conMayuscula(r.label)}${r.inUse ? '' : ' · guardado'}`;

export const reservasEtiqueta = (n: number) => (n === 1 ? 'reserva por venir' : 'reservas por venir');
export const lugaresEtiqueta = (n: number) => (n === 1 ? 'lugar por clase' : 'lugares por clase');

/** Los lugares por clase que quedarían sin él. Si otra persona ya lo sacó mientras, `enUso` ya no lo cuenta. */
export const lugaresSin = (v: Pick<ReformersVista, 'enUso'>, r: Pick<ReformerVista, 'inUse'>) => (r.inUse ? v.enUso - 1 : v.enUso);

/** El renglón de «¿Sacar de uso…?» (D-54): solo si alguien tiene reserva en él. */
export const apoyoAlSacar = (r: Pick<ReformerVista, 'reservas'>) => (r.reservas > 0 ? ['A cada una se le avisa para que elija otro lugar.'] : []);

/** El único en uso no se puede sacar: la hoja abre ya con el error de la 2b y el botón apagado. */
export const errorAlSacar = (v: Pick<ReformersVista, 'enUso'>, r: Pick<ReformerVista, 'inUse'>) => (r.inUse && v.enUso <= 1 ? ULTIMO_EN_USO : null);

/** El renglón de agregar uno (spec 9: «cada clase pasa de 5 a 6 lugares»). */
export const apoyoAlAgregar = (v: Pick<ReformersVista, 'enUso'>) => [`Cada clase pasa de ${v.enUso} a ${v.enUso + 1} lugares.`];

/** «Guardar» solo si cambió dónde está (sin contar espacios en las orillas: el servidor los quita). */
export const botonNombre = (antes: string, ahora: string): Boton =>
  ahora.trim() === antes.trim() ? { texto: 'Cambia algo primero', apagado: true } : { texto: 'Guardar', apagado: false };

/**
 * El «Listo» al sacarlo de uso; si a alguien se le canceló, lo dice (duda nueva: la reserva que se cancela). Con varias
 * se cuentan reservas, no alumnas: la misma puede tener dos en ese reformer.
 */
export function textoListoFuera(n: number, f: Pick<ReformerFuera, 'canceladas'>): string {
  const base = `Listo. El reformer ${n} ya no se puede reservar.`;
  if (f.canceladas === 1) return `${base} A una alumna se le canceló por falta de lugar y se le regresó la clase.`;
  if (f.canceladas > 1) return `${base} Se cancelaron ${f.canceladas} reservas por falta de lugar y a cada alumna se le regresó su clase.`;
  return base;
}
export const textoListoDentro = (n: number) => `Listo. El reformer ${n} ya se puede reservar.`;
/** «Listo. Ya son 6 reformers.» (p3-linea.js:162); con alguno guardado, «en uso» para que no se lea como el total. */
export const textoListoNuevo = (enUso: number, guardados: number) => `Listo. Ya son ${enUso} reformers${guardados > 0 ? ' en uso' : ''}.`;
