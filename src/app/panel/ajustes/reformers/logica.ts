import type { ReformerFuera } from '@/lib/booking/reformer-fuera';
import type { ApartadoFuera, FilaNoCabe, PreviaSacar, ReformerVista, ReformersVista } from '@/lib/equipo/reformers';
import { capitalizar as conMayuscula } from '@/lib/text';

/*
 * Los reformers en la pantalla (spec del panel, sección 9; dibujo: bloque 3, `reformers`, p3-linea.js:147-166; «Sacar de
 * uso», vuelta 2 y grupo F del bloque 10). Puro: lo usan la vista y las hojas. Los textos que repite del servidor se
 * comparan con los suyos en la prueba (no se importan: `reformers.ts` lee la base y no entra al navegador).
 */

/** Igual a `YA_LO_SACARON` de `src/lib/equipo/reformers.ts` (tests/ajustes-reformers.test.ts lo revisa). */
export const YA_LO_SACARON = 'Alguien más ya lo sacó de uso.';
/** Igual a `MIENTRAS_LO_VEIAS` de `src/lib/ajustes/marca.ts` (la prueba lo revisa). */
export const MIENTRAS_LO_VEIAS = 'Alguien cambió esto mientras lo veías.';
/** Bajo su renglón, si al tocar el interruptor no llegó la vista previa (grupo F, `e3-espera`). */
export const NO_SE_CARGO = 'No se pudo cargar. Revisa tu internet y vuelve a intentar.';
/** El ejemplo del campo al agregar uno (`RF6`, p3-linea.js:147). */
export const EJEMPLO_LUGAR = 'junto al espejo';
export const TEXTO_LISTO_NOMBRE = 'Listo. Ya se ve así al elegir lugar.';

/**
 * Las dos tarjetas (.b3-dos, p3-linea.css:138): lado a lado en computadora si cada una tiene 300 px de letra normal; con
 * el menú abierto a 1024 y la letra «Más grande» no caben sin partir cada renglón, y van una sobre otra.
 */
export const DOS_TARJETAS = 'grid gap-4 lg:grid-cols-[repeat(auto-fit,minmax(min(100%,18.75rem),1fr))] lg:items-start lg:gap-5';

export type Boton = { texto: string; apagado: boolean };

export { conMayuscula };

/** «5 en uso» o «4 en uso · 1 guardado» (`b3-sal-p`, p3-linea.js:163). */
export function resumenSalon(v: Pick<ReformersVista, 'reformers' | 'enUso'>): string {
  const fuera = v.reformers.length - v.enUso;
  return fuera === 0 ? `${v.enUso} en uso` : `${v.enUso} en uso · ${fuera} ${fuera === 1 ? 'guardado' : 'guardados'}`;
}

/** Debajo de «Reformer 4»: dónde está y, si está fuera de uso, «guardado» (p3-linea.js:164). */
export const detalleReformer = (r: Pick<ReformerVista, 'label' | 'inUse'>) => `${conMayuscula(r.label)}${r.inUse ? '' : ' · guardado'}`;

export const reservasEtiqueta = (n: number) => (n === 1 ? 'reserva por venir' : 'reservas por venir');
export const lugaresEtiqueta = (n: number) => (n === 1 ? 'lugar por clase' : 'lugares por clase');

type PreviaLista = Extract<PreviaSacar, { estado: 'lista' }>;
export type IconoNumero = 'boleto' | 'users' | 'pasa' | 'cancela';
export type IconoApoyo = 'chat' | 'ren';
/**
 * Lo que pinta «¿Sacar de uso…?». `lista`: los dos números, las que no caben, su renglón de apoyo y el botón (a, b, bm,
 * bs, c y el grupo F); al final de la lista, los apartados mientras pagan que no caben en otro reformer (`apartados`, T7),
 * que ni los números ni el botón cuentan. `aviso`: no hay nada que sacar y solo trae «Entendido»: es el único en uso (d, con su renglón bajo
 * el título también en celular) o ya lo sacaron (h2, con su error).
 */
export type EstadoHojaSacar =
  | { tipo: 'lista'; titulo: string; numeros: { icono: IconoNumero; valor: number; etiqueta: string }[]; filas: FilaNoCabe[]; apartados: ApartadoFuera[]; apoyo: { icono: IconoApoyo; texto: string }; boton: string }
  | { tipo: 'aviso'; titulo: string; bajoTitulo: string | null; error: string | null };

const tituloSacar = (n: number) => `¿Sacar de uso el reformer ${n}?`;

/** El renglón de apoyo (vuelta 2 y grupo F): con Ilimitado no se regresa ninguna clase, así que solo se avisa. */
function apoyoDe(p: PreviaLista): { icono: IconoApoyo; texto: string } {
  if (p.reservas === 0) return { icono: 'ren', texto: 'Lo vuelves a poner cuando quieras.' };
  const una = p.cancelan === 1;
  if (p.cancelan === 0) return { icono: 'chat', texto: p.reservas === 1 ? 'La pasamos a otro reformer y le avisamos.' : 'Las pasamos a otro reformer y les avisamos.' };
  if (p.ilimitadas === p.cancelan) return { icono: 'chat', texto: una ? 'Le avisamos.' : 'Les avisamos.' };
  return { icono: 'chat', texto: una ? 'Le avisamos y se le regresa la clase.' : 'Les avisamos y se les regresa la clase.' };
}

export function estadoHojaSacar(n: number, p: PreviaSacar): EstadoHojaSacar {
  if (p.estado === 'unico') return { tipo: 'aviso', titulo: `El reformer ${n} es el único en uso`, bajoTitulo: 'Pon otro en uso primero.', error: null };
  if (p.estado === 'fuera') return { tipo: 'aviso', titulo: tituloSacar(n), bajoTitulo: null, error: YA_LO_SACARON };
  // Con alguna que no cabe, los dos números se ven siempre, aunque uno sea 0.
  const numeros =
    p.cancelan === 0
      ? [
          { icono: 'boleto' as const, valor: p.reservas, etiqueta: reservasEtiqueta(p.reservas) },
          { icono: 'users' as const, valor: p.lugares, etiqueta: lugaresEtiqueta(p.lugares) },
        ]
      : [
          { icono: 'pasa' as const, valor: p.pasan, etiqueta: p.pasan === 1 ? 'pasa a otro reformer' : 'pasan a otro reformer' },
          { icono: 'cancela' as const, valor: p.cancelan, etiqueta: p.cancelan === 1 ? 'se cancela' : 'se cancelan' },
        ];
  return {
    tipo: 'lista',
    titulo: tituloSacar(n),
    numeros,
    filas: p.noCaben,
    apartados: p.apartadosFuera,
    apoyo: apoyoDe(p),
    boton: p.cancelan === 0 ? 'Sí, sacarlo de uso' : `Sí, sacarlo y cancelar ${p.cancelan}`,
  };
}

/**
 * Cambió mientras lo veía (plan, duda 4; grupo F, `e3-choque`): qué cambió y cómo queda, en el lugar del renglón de
 * apoyo. Con los mismos números, «Alguien cambió esto mientras lo veías.». Si ya lo sacaron o es el único, `null`: lo
 * dice la hoja misma (h2 y d). Cualquier otro mensaje del servidor va tal cual.
 */
export function textoDelCambio(antes: PreviaLista, ahora: PreviaSacar, mensaje: string): string | null {
  if (ahora.estado !== 'lista') return null;
  if (mensaje !== MIENTRAS_LO_VEIAS) return mensaje;
  const mas = ahora.reservas - antes.reservas;
  const que =
    mas === 1
      ? 'Entró otra reserva.'
      : mas > 1
        ? `Entraron ${mas} reservas.`
        : mas === -1
          ? 'Hay una reserva menos.'
          : mas < -1
            ? `Hay ${-mas} reservas menos.`
            : // Las mismas reservas: solo si cambió cuántas se cancelan. Si solo cambiaron los lugares por clase, «Ahora…»
              // no diría nada nuevo (o diría algo falso, como «Ya no tiene reservas» si nunca tuvo).
              ahora.cancelan !== antes.cancelan && ahora.reservas > 0
              ? 'Cambiaron los lugares.'
              : null;
  if (!que) return MIENTRAS_LO_VEIAS;
  const como =
    ahora.reservas === 0
      ? 'Ya no tiene reservas por venir.'
      : ahora.cancelan === 0
        ? 'Ahora todas caben en otro reformer.'
        : ahora.cancelan === 1
          ? 'Ahora se cancela 1.'
          : `Ahora se cancelan ${ahora.cancelan}.`;
  return `${que} ${como}`;
}

/** El renglón de agregar uno (spec 9: «cada clase pasa de 5 a 6 lugares»). */
export const apoyoAlAgregar = (v: Pick<ReformersVista, 'enUso'>) => [`Cada clase pasa de ${v.enUso} a ${v.enUso + 1} lugares.`];

/** «Guardar» solo si cambió dónde está (sin contar espacios en las orillas: el servidor los quita). */
export const botonNombre = (antes: string, ahora: string): Boton =>
  ahora.trim() === antes.trim() ? { texto: 'Cambia algo primero', apagado: true } : { texto: 'Guardar', apagado: false };

/**
 * El «Listo» al sacarlo de uso (ga, gb y gc de la vuelta 2; los singulares, grupo F `e3-listo`). Se cuentan reservas, no
 * alumnas: la misma puede tener dos en ese reformer.
 */
export function textoListoFuera(n: number, f: Pick<ReformerFuera, 'movidas' | 'canceladas'>): string {
  const { movidas: m, canceladas: c } = f;
  if (m === 0 && c === 0) return `Listo. El reformer ${n} quedó guardado.`;
  if (c === 0) return m === 1 ? 'Listo. La reserva pasó a otro reformer.' : `Listo. Las ${m} reservas pasaron a otro reformer.`;
  if (m === 0) return c === 1 ? 'Listo. La reserva se canceló.' : `Listo. Las ${c} reservas se cancelaron.`;
  return `Listo. ${m} ${m === 1 ? 'reserva pasó' : 'reservas pasaron'} a otro reformer y ${c} ${c === 1 ? 'se canceló' : 'se cancelaron'}.`;
}
/**
 * «Deshacer» solo si nada se movió: con reservas movidas o canceladas, volver a ponerlo en uso no las regresa. Las ofertas
 * de la lista de espera no cuentan: al volver a usarlo, el reloj las vuelve a ofrecer (plan, duda 6).
 */
export const sePuedeDeshacer = (f: Pick<ReformerFuera, 'movidas' | 'canceladas'>) => f.movidas === 0 && f.canceladas === 0;
export const textoListoDentro = (n: number) => `Listo. El reformer ${n} ya se puede reservar.`;
/** «Listo. Ya son 6 reformers.» (p3-linea.js:162); con alguno guardado, «en uso» para que no se lea como el total. */
export const textoListoNuevo = (enUso: number, guardados: number) => `Listo. Ya son ${enUso} reformers${guardados > 0 ? ' en uso' : ''}.`;
