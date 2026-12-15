import type { Pago } from '@/lib/equipo/ventas';
import { formatMXN } from '@/lib/formato-dinero';

/*
 * «¿Cómo paga?» con una o varias formas (spec 8.2; D-38 y D-51), portado del dibujo (`p6-linea.js:189-268`: `cta6`, `st6`,
 * `pago6h`; `FP` en `p2-linea.js:255`). Puro: lo usan las cuatro hojas que venden, en el navegador. Desde la crítica 1
 * (2026-12-15) ya no se reparte tocando otra forma: un toque elige una forma y tocar otra la cambia; «Diferentes formas de
 * pago» prende el reparto (`repartir`), y ahí, como antes, se tocan dos o tres: se escriben las primeras y la última se
 * pone sola con lo que falta, mientras no se escriba a mano. Lo escrito son pesos enteros (los precios lo son,
 * `EN_PESOS`); la cuenta va en centavos, para que un precio viejo con centavos igual cuadre. Lo único que arma el pago que
 * se manda es `pagoParaEnviar`: nunca uno que no sume el precio.
 */

/** Las formas, en el orden del servidor (`PAY_METHODS`; la prueba comprueba que son iguales en valor y en tipo). */
export const FORMAS = ['efectivo', 'tarjeta', 'transferencia'] as const;
export type Forma = (typeof FORMAS)[number];

/** Su nombre en el botón, cómo lo dice un renglón (`FORMA_TEXTO` del servidor) y el renglón de apoyo con una sola forma. */
export const NOMBRE_FORMA: Record<Forma, { nombre: string; como: string; apoyo: (precio: string) => string }> = {
  efectivo: { nombre: 'Efectivo', como: 'en efectivo', apoyo: (p) => `Recibe los ${p} en efectivo.` },
  tarjeta: { nombre: 'Tarjeta', como: 'con tarjeta', apoyo: (p) => `Cóbrale los ${p} en la terminal.` },
  transferencia: { nombre: 'Transferencia', como: 'por transferencia', apoyo: (p) => `Revisa que ya te llegaron los ${p}.` },
};

/**
 * Lo que la hoja lleva del pago. `formas`, en el orden en que se tocaron (de ahí su número); `montos`, lo escrito (solo
 * dígitos: pesos enteros; sin llave si está vacío); `aMano`, si la última se escribió a mano siendo la última (entonces ya
 * no se pone sola); `cortesia`, en lugar de las formas; `repartir`, «Diferentes formas de pago» prendido (crítica 1,
 * 2026-12-15): solo así tocar otra forma la suma en vez de cambiarla.
 */
export type EstadoPago = { formas: Forma[]; montos: Partial<Record<Forma, string>>; aMano: Partial<Record<Forma, boolean>>; cortesia: boolean; repartir: boolean };
export const PAGO_VACIO: EstadoPago = { formas: [], montos: {}, aMano: {}, cortesia: false, repartir: false };

const sinLlave = <T>(o: Partial<Record<Forma, T>>, f: Forma): Partial<Record<Forma, T>> => {
  const r = { ...o };
  delete r[f];
  return r;
};

/**
 * Tocar una forma. Siempre quita la cortesía. Sin el reparto (crítica 1, 2026-12-15): la elige sola; si es la que ya
 * estaba, se quita (como antes, tocar la elegida la apaga). Con el reparto: si ya está, se quita (con su monto y su «a
 * mano»); si no, va al final. Al quedar
 * una forma o ninguna ya no se ve ningún monto, así que se olvida todo lo escrito: si no, al volver a repartir regresaría solo
 * y el botón se prendería sin que nadie escribiera. De tres a dos, las que quedan conservan lo que se ve; la que pasa a
 * ponerse sola olvida lo que tenía escrito, por lo mismo.
 */
export function tocarForma(e: EstadoPago, f: Forma): EstadoPago {
  if (!e.repartir) return { formas: e.formas.includes(f) ? [] : [f], montos: {}, aMano: {}, cortesia: false, repartir: false };
  if (e.formas.includes(f)) {
    const formas = e.formas.filter((x) => x !== f);
    if (formas.length < 2) return { formas, montos: {}, aMano: {}, cortesia: false, repartir: true };
    const ultima = formas[formas.length - 1];
    const montos = sinLlave(e.montos, f);
    return { formas, montos: e.aMano[ultima] ? montos : sinLlave(montos, ultima), aMano: sinLlave(e.aMano, f), cortesia: false, repartir: true };
  }
  return { formas: [...e.formas, f], montos: e.montos, aMano: e.aMano, cortesia: false, repartir: true };
}

/**
 * «Diferentes formas de pago» (crítica 1, 2026-12-15). Con `true` prende el reparto: la forma elegida se queda como la
 * primera y quita la cortesía (con el reparto no se ofrece, D-51). Con `false` regresa a una sola forma: se queda la
 * primera que se tocó (o ninguna, si no había) y se olvida lo escrito, como al quedar una sola forma en el reparto.
 */
export function elegirReparto(e: EstadoPago, si: boolean): EstadoPago {
  return si
    ? { formas: e.formas, montos: e.montos, aMano: e.aMano, cortesia: false, repartir: true }
    : { formas: e.formas.slice(0, 1), montos: {}, aMano: {}, cortesia: false, repartir: false };
}

/**
 * Lo que se escribe en el monto de `f` (cada tecla trae el campo entero). Si `f` es la última, queda «a mano» mientras lo
 * guardado no esté vacío: borrarla, o dejarla en 0, la vuelve a poner sola (como el dibujo, `num6(…) || ''`). Si no es
 * la última, pierde el «a mano» que trajera de cuando lo fue: al volver a ser la última se pone sola. Una forma que no está
 * elegida no se escribe, ni la única: con una sola no hay campo, y lo escrito quedaría escondido.
 */
export function escribirMonto(e: EstadoPago, f: Forma, texto: string): EstadoPago {
  if (e.formas.length < 2 || !e.formas.includes(f)) return e;
  const v = leerPesos(texto);
  const montos = v === '' ? sinLlave(e.montos, f) : { ...e.montos, [f]: v };
  const aMano = e.formas.at(-1) === f ? { ...e.aMano, [f]: v !== '' } : sinLlave(e.aMano, f);
  return { ...e, montos, aMano };
}

/** «Es cortesía»: con `true` quita las formas, sus montos y el reparto; con `false`, solo la cortesía. */
export function elegirCortesia(e: EstadoPago, si: boolean): EstadoPago {
  return si ? { formas: [], montos: {}, aMano: {}, cortesia: true, repartir: false } : { ...e, cortesia: false };
}

/**
 * Lo escrito, como lo guarda el campo: solo los dígitos, sin ceros a la izquierda y hasta 6 («$1,200» → «1200»; «12.50» →
 * «1250», como el dibujo: el campo es numérico y se vuelve a escribir con sus comas en cada tecla; «0» → «»). Con texto,
 * no con números: nada de `1e+21` con muchos dígitos.
 */
export function leerPesos(texto: string): string {
  return texto.replace(/\D/g, '').replace(/^0+/, '').slice(0, 6);
}

/** Un monto del pago repartido: `numero`, de 1 a 3, el orden en que se tocó; `solo`, se pone sola. */
export type MontoDelPago = { forma: Forma; numero: number; cents: number; solo: boolean };
/**
 * El renglón que dice cómo va la cuenta (`st6`) y lo que dice el botón mientras no cuadra (vacío si cuadra). Su ícono, en
 * la pieza (tarea 3): `cuadra` → `okc`; `falta_escribir` → `lapiz`; los demás → `aviso`.
 */
export type EstadoDeLaCuenta = { tipo: 'cuadra' | 'falta_escribir' | 'faltan' | 'sobran' | 'en_cero'; texto: string; boton: string };
/**
 * Todo lo que la hoja pinta del pago: los montos y el renglón de estado (con dos o más formas), el renglón de apoyo (con
 * una o ninguna, o la cortesía; va en `apoyo` de `HojaD33`, para que el error lo quite) y el botón. `cuadra`: lo que se
 * cobra suma el precio (una forma, o varias que cuadran); con cortesía, `false` (no se cobra).
 */
export type CuentaDelPago = { montos: MontoDelPago[]; estado: EstadoDeLaCuenta | null; apoyo: string | null; boton: { texto: string; listo: boolean }; cuadra: boolean };

/** Lo que va después de «Ya pagó $…:» o «Es cortesía:» en el botón final (`p2-linea.js:304,329`, `p6-linea.js:301`). Vender desde la ficha no lleva. */
export const QUE_ALTA = 'darla de alta';
export const QUE_LLEGO = 'reservar';
export const QUE_VENDER_Y_RESERVAR = 'vender y reservar';

const enCentavos = (escrito: string | undefined) => Number(leerPesos(escrito ?? '') || '0') * 100;

/** La cuenta del pago (`cta6` + `st6` + el botón de `pago6h`), en centavos. `que` vacío o null: el botón sin dos puntos. */
export function cuentaDelPago(e: EstadoPago, precioCents: number, que?: string | null): CuentaDelPago {
  const precio = formatMXN(precioCents);
  const ya = `Ya pagó ${precio}${que ? `: ${que}` : ''}`;
  if (e.cortesia) {
    return { montos: [], estado: null, apoyo: 'Queda anotado que fue cortesía y que la diste tú.', boton: { texto: `Es cortesía: ${que || 'dárselo'}`, listo: true }, cuadra: false };
  }
  const n = e.formas.length;
  if (n === 0) return { montos: [], estado: null, apoyo: 'Tú le cobras; aquí queda anotado cómo pagó.', boton: { texto: 'Elige cómo paga', listo: false }, cuadra: false };
  // Un pago de $0 el servidor no lo acepta (`amountCents` > 0); Ajustes no deja precios de menos de $1.
  if (n === 1) return { montos: [], estado: null, apoyo: NOMBRE_FORMA[e.formas[0]].apoyo(precio), boton: { texto: ya, listo: precioCents > 0 }, cuadra: precioCents > 0 };

  // La última se pone sola mientras no se escriba a mano: lo que falta, si nada falta escribir y queda algo positivo; si no, 0.
  const ultima = e.formas[n - 1];
  const sola = e.aMano[ultima] ? null : ultima;
  const valor: Partial<Record<Forma, number>> = {};
  let suma = 0;
  let sinMonto: Forma | null = null; // la primera sin monto
  for (const f of e.formas) {
    if (f === sola) continue;
    const c = enCentavos(e.montos[f]);
    valor[f] = c;
    suma += c;
    if (c === 0 && sinMonto === null) sinMonto = f;
  }
  if (sola !== null) {
    const loQueFalta = sinMonto === null && precioCents - suma > 0 ? precioCents - suma : 0;
    valor[sola] = loQueFalta;
    suma += loQueFalta;
  }
  const dif = precioCents - suma;
  const cuadra = sinMonto === null && dif === 0 && e.formas.every((f) => (valor[f] ?? 0) > 0);
  const estado: EstadoDeLaCuenta = cuadra
    ? { tipo: 'cuadra', texto: `Cuadra: los montos suman ${precio}.`, boton: '' }
    : sinMonto !== null
      ? {
          tipo: 'falta_escribir',
          texto: sola !== null ? (n > 2 ? 'Escribe los dos primeros; el otro se pone solo.' : 'Escribe el primer monto; el otro se pone solo.') : 'Falta escribir un monto.',
          boton: 'Falta escribir un monto',
        }
      : dif > 0
        ? { tipo: 'faltan', texto: `Faltan ${formatMXN(dif)} para completar los ${precio}.`, boton: `Faltan ${formatMXN(dif)}` }
        : dif < 0
          ? { tipo: 'sobran', texto: `Sobran ${formatMXN(-dif)}: revisa los montos.`, boton: `Sobran ${formatMXN(-dif)}` }
          : { tipo: 'en_cero', texto: 'Una forma quedó en $0: baja la otra o quítala.', boton: 'Revisa los montos' };
  return {
    montos: e.formas.map((f, i) => ({ forma: f, numero: i + 1, cents: valor[f] ?? 0, solo: f === sola })),
    estado,
    apoyo: null,
    boton: cuadra ? { texto: ya, listo: true } : { texto: estado.boton, listo: false },
    cuadra,
  };
}

/**
 * El pago que se manda (`Pago` de `ventas.ts`): la cortesía; o, si el botón está listo, las formas en el orden en que se
 * tocaron con lo que lleva cada una y el precio que se enseñó (`precioVisto`). Si no, `null` (el botón va apagado). Revisa
 * otra vez la suma antes de devolver: **nunca** sale un pago que no sume el precio.
 */
export function pagoParaEnviar(e: EstadoPago, precioCents: number): Pago | null {
  if (e.cortesia) return { cortesia: true };
  if (!Number.isSafeInteger(precioCents) || precioCents <= 0 || new Set(e.formas).size !== e.formas.length) return null;
  const c = cuentaDelPago(e, precioCents);
  if (!c.boton.listo) return null;
  const pagos = e.formas.length === 1 ? [{ method: e.formas[0], amountCents: precioCents }] : c.montos.map((m) => ({ method: m.forma, amountCents: m.cents }));
  if (pagos.some((p) => p.amountCents <= 0) || pagos.reduce((s, p) => s + p.amountCents, 0) !== precioCents) return null;
  return { cortesia: false, precioVisto: precioCents, pagos };
}

/**
 * «Es cortesía» se ofrece con su permiso y mientras el pago no esté repartido (D-51): ni con dos formas ni con «Diferentes
 * formas de pago» prendido (crítica 1, 2026-12-15); con una forma elegida, sí.
 */
export function ofreceCortesia(e: EstadoPago, puede: boolean): boolean {
  return puede && !e.repartir && e.formas.length < 2;
}
