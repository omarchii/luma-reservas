import { describe, expect, expectTypeOf, it } from 'vitest';
import { PAY_METHODS, type PayMethod } from '@/db/schema';
import { FORMA_TEXTO, pagoSchema } from '@/lib/equipo/ventas';
import { formatMXN } from '@/lib/formato-dinero';
import {
  FORMAS, NOMBRE_FORMA, PAGO_VACIO, QUE_ALTA, QUE_LLEGO, QUE_VENDER_Y_RESERVAR,
  cuentaDelPago, elegirCortesia, elegirReparto, escribirMonto, leerPesos, ofreceCortesia, pagoParaEnviar, tocarForma,
  type EstadoPago, type Forma,
} from '@/lib/panel/alumnas/pago';

const DOCE = 210000; // «12 clases», $2,100, en centavos
type Paso = (e: EstadoPago) => EstadoPago;
const toca = (f: Forma): Paso => (e) => tocarForma(e, f);
const escribe = (f: Forma, texto: string): Paso => (e) => escribirMonto(e, f, texto);
/** «Diferentes formas de pago» (crítica 1, 2026-12-15): prende o apaga el reparto. */
const reparte: Paso = (e) => elegirReparto(e, true);
const unaSola: Paso = (e) => elegirReparto(e, false);
const con = (...pasos: Paso[]) => pasos.reduce((e, p) => p(e), PAGO_VACIO);
/** [forma, número, centavos, se pone sola] de cada monto. */
const montos = (e: EstadoPago, precio = DOCE) => cuentaDelPago(e, precio).montos.map((m) => [m.forma, m.numero, m.cents, m.solo]);
const estado = (e: EstadoPago, precio = DOCE) => cuentaDelPago(e, precio).estado;

describe('las formas y sus textos (FP, p2-linea.js:255)', () => {
  it('FORMAS es PAY_METHODS, en valor y en tipo (sin importar valores del esquema en el navegador)', () => {
    expect([...FORMAS]).toEqual([...PAY_METHODS]);
    expectTypeOf<Forma>().toEqualTypeOf<PayMethod>();
  });

  it('los textos del dibujo; «como» es el del servidor (`FORMA_TEXTO`)', () => {
    expect(FORMAS.map((f) => NOMBRE_FORMA[f].nombre)).toEqual(['Efectivo', 'Tarjeta', 'Transferencia']);
    for (const f of FORMAS) expect(NOMBRE_FORMA[f].como).toBe(FORMA_TEXTO[f]);
    expect(FORMAS.map((f) => NOMBRE_FORMA[f].apoyo(formatMXN(DOCE)))).toEqual([
      'Recibe los $2,100 en efectivo.', 'Cóbrale los $2,100 en la terminal.', 'Revisa que ya te llegaron los $2,100.',
    ]);
  });

  it('lo que dice el botón final después de los dos puntos (p2-linea.js:304,329; p6-linea.js:301)', () => {
    expect([QUE_ALTA, QUE_LLEGO, QUE_VENDER_Y_RESERVAR]).toEqual(['darla de alta', 'reservar', 'vender y reservar']);
  });
});

describe('leerPesos (lo escrito: pesos enteros, como `num6` y el campo numérico del dibujo)', () => {
  it('solo dígitos, sin ceros a la izquierda y hasta 6', () => {
    const casos: [string, string][] = [
      ['', ''], ['0', ''], ['000', ''], ['$1,200', '1200'], ['12.50', '1250'], ['1234567', '123456'], ['0012', '12'],
      ['abc', ''], [' 2 100 ', '2100'], ['-300', '300'], ['9'.repeat(30), '999999'],
    ];
    for (const [texto, sale] of casos) expect(leerPesos(texto), texto).toBe(sale);
  });
});

describe('tocar, escribir y la cortesía', () => {
  it('sin reparto, tocar una forma la elige sola: tocar otra la cambia y tocar la misma la quita (crítica 1, 2026-12-15)', () => {
    const efectivo = con(toca('efectivo'));
    expect(efectivo).toEqual({ formas: ['efectivo'], montos: {}, aMano: {}, cortesia: false, repartir: false });
    expect(tocarForma(efectivo, 'tarjeta')).toEqual({ formas: ['tarjeta'], montos: {}, aMano: {}, cortesia: false, repartir: false });
    expect(tocarForma(efectivo, 'efectivo')).toEqual(PAGO_VACIO);
    expect(montos(con(toca('efectivo'), toca('tarjeta'), toca('transferencia')))).toEqual([]);
  });

  it('«Diferentes formas de pago» prende el reparto: la forma elegida se queda como la primera y tocar otra la suma', () => {
    const e = con(toca('efectivo'), reparte);
    expect(e).toEqual({ formas: ['efectivo'], montos: {}, aMano: {}, cortesia: false, repartir: true });
    expect(tocarForma(e, 'tarjeta').formas).toEqual(['efectivo', 'tarjeta']);
    expect(con(reparte)).toEqual({ ...PAGO_VACIO, repartir: true });
    // Desde la cortesía: la cortesía se quita (con el reparto no se ofrece).
    expect(elegirReparto(elegirCortesia(PAGO_VACIO, true), true)).toEqual({ ...PAGO_VACIO, repartir: true });
  });

  it('apagar el reparto regresa a una sola forma: la primera tocada, sin montos; sin ninguna, ninguna', () => {
    const tres = con(reparte, toca('tarjeta'), toca('efectivo'), toca('transferencia'), escribe('tarjeta', '500'), escribe('efectivo', '1000'));
    expect(elegirReparto(tres, false)).toEqual({ formas: ['tarjeta'], montos: {}, aMano: {}, cortesia: false, repartir: false });
    expect(con(reparte, unaSola)).toEqual(PAGO_VACIO);
    expect(cuentaDelPago(elegirReparto(tres, false), DOCE).boton).toEqual({ texto: 'Ya pagó $2,100', listo: true });
  });

  it('con el reparto, tocar suma la forma al final (el orden del toque); tocarla otra vez la quita con su monto; no cambia lo que recibe', () => {
    const e = con(reparte, toca('tarjeta'), toca('efectivo'), escribe('tarjeta', '500'));
    expect(e.formas).toEqual(['tarjeta', 'efectivo']);
    const sin = tocarForma(e, 'tarjeta');
    expect(sin).toEqual({ formas: ['efectivo'], montos: {}, aMano: {}, cortesia: false, repartir: true });
    expect(e.formas).toEqual(['tarjeta', 'efectivo']); // la de antes no cambió
    expect(PAGO_VACIO).toEqual({ formas: [], montos: {}, aMano: {}, cortesia: false, repartir: false });
  });

  it('al quedar una forma o ninguna se olvida lo escrito: ningún monto que ya no se veía regresa solo', () => {
    const dos = con(reparte, toca('efectivo'), toca('tarjeta'), escribe('efectivo', '1000'), escribe('tarjeta', '900'));
    const una = tocarForma(dos, 'tarjeta');
    expect(una).toEqual({ formas: ['efectivo'], montos: {}, aMano: {}, cortesia: false, repartir: true });
    expect(cuentaDelPago(una, DOCE).boton).toEqual({ texto: 'Ya pagó $2,100', listo: true });
    // 2 → 1 → 2, con la misma y con otra forma: falta escribir y el botón, apagado.
    for (const f of ['tarjeta', 'transferencia'] as const) {
      const otra = tocarForma(una, f);
      expect(montos(otra), f).toEqual([['efectivo', 1, 0, false], [f, 2, 0, true]]);
      expect(cuentaDelPago(otra, DOCE), f).toMatchObject({ estado: { tipo: 'falta_escribir' }, boton: { listo: false } });
    }
    expect(tocarForma(una, 'efectivo')).toEqual({ ...PAGO_VACIO, repartir: true });
  });

  it('de tres a dos, lo que se ve se queda', () => {
    const tres = con(reparte, toca('efectivo'), toca('tarjeta'), toca('transferencia'), escribe('efectivo', '500'), escribe('tarjeta', '1000'), escribe('transferencia', '300'));
    expect(montos(tocarForma(tres, 'efectivo'))).toEqual([['tarjeta', 1, 100000, false], ['transferencia', 2, 30000, false]]);
    expect(montos(tocarForma(tres, 'tarjeta'))).toEqual([['efectivo', 1, 50000, false], ['transferencia', 2, 30000, false]]);
  });

  it('con una sola forma no se escribe ningún monto: quedaría escondido y regresaría al tocar otra', () => {
    const una = con(toca('efectivo'));
    expect(escribirMonto(una, 'efectivo', '500')).toEqual(una);
  });

  it('de tres a dos, la que pasa a ponerse sola olvida lo que tenía escrito: al tocar otra tercera no regresa', () => {
    const tres = con(reparte, toca('efectivo'), toca('tarjeta'), toca('transferencia'), escribe('efectivo', '500'), escribe('tarjeta', '1000'));
    const dos = tocarForma(tres, 'transferencia');
    expect(montos(dos)).toEqual([['efectivo', 1, 50000, false], ['tarjeta', 2, 160000, true]]);
    const otra = tocarForma(dos, 'transferencia');
    expect(montos(otra)).toEqual([['efectivo', 1, 50000, false], ['tarjeta', 2, 0, false], ['transferencia', 3, 0, true]]);
    expect(cuentaDelPago(otra, DOCE)).toMatchObject({ estado: { tipo: 'falta_escribir' }, boton: { listo: false } });
    // Si se escribió a mano siendo la última, es lo que se ve: se queda.
    const aMano = con(reparte, toca('efectivo'), toca('tarjeta'), escribe('efectivo', '500'), escribe('tarjeta', '1000'), toca('transferencia'), toca('transferencia'));
    expect(montos(aMano)).toEqual([['efectivo', 1, 50000, false], ['tarjeta', 2, 100000, false]]);
  });

  it('escribir: «a mano» solo cuenta en la última; borrarla o dejarla en 0 la vuelve a poner sola; una forma no elegida no se escribe', () => {
    const e = con(reparte, toca('efectivo'), toca('tarjeta'), escribe('efectivo', '$1,000'));
    expect(e.montos).toEqual({ efectivo: '1000' });
    expect(e.aMano).toEqual({});
    const aMano = escribirMonto(e, 'tarjeta', '900');
    expect(aMano.aMano).toEqual({ tarjeta: true });
    expect(escribirMonto(aMano, 'tarjeta', '').aMano).toEqual({ tarjeta: false });
    expect(escribirMonto(aMano, 'tarjeta', '0').aMano).toEqual({ tarjeta: false });
    expect(escribirMonto(e, 'transferencia', '300')).toBe(e);
  });

  it('la cortesía quita las formas, sus montos y el reparto; tocar una forma quita la cortesía', () => {
    const e = elegirCortesia(con(reparte, toca('efectivo'), toca('tarjeta'), escribe('efectivo', '1000')), true);
    expect(e).toEqual({ formas: [], montos: {}, aMano: {}, cortesia: true, repartir: false });
    expect(tocarForma(e, 'tarjeta')).toMatchObject({ formas: ['tarjeta'], cortesia: false });
    expect(elegirCortesia(e, false).cortesia).toBe(false);
  });
});

describe('la cuenta (cuentaDelPago, en centavos; textos de st6 y pago6h)', () => {
  it('sin forma, con una y con cortesía: sin montos ni renglón de estado; su apoyo y su botón', () => {
    expect(cuentaDelPago(PAGO_VACIO, DOCE)).toEqual({
      montos: [], estado: null, apoyo: 'Tú le cobras; aquí queda anotado cómo pagó.', boton: { texto: 'Elige cómo paga', listo: false }, cuadra: false,
    });
    expect(cuentaDelPago(con(toca('tarjeta')), DOCE)).toEqual({
      montos: [], estado: null, apoyo: 'Cóbrale los $2,100 en la terminal.', boton: { texto: 'Ya pagó $2,100', listo: true }, cuadra: true,
    });
    expect(cuentaDelPago(con(toca('efectivo')), DOCE, QUE_VENDER_Y_RESERVAR).boton.texto).toBe('Ya pagó $2,100: vender y reservar');
    const cortesia = elegirCortesia(PAGO_VACIO, true);
    expect(cuentaDelPago(cortesia, DOCE)).toEqual({
      montos: [], estado: null, apoyo: 'Queda anotado que fue cortesía y que la diste tú.', boton: { texto: 'Es cortesía: dárselo', listo: true }, cuadra: false,
    });
    expect(cuentaDelPago(cortesia, DOCE, QUE_ALTA).boton.texto).toBe('Es cortesía: darla de alta');
    expect(cuentaDelPago(cortesia, DOCE, '').boton.texto).toBe('Es cortesía: dárselo'); // como el dibujo: `que || 'dárselo'`
  });

  it('dos formas: recién tocadas falta el primero; escrito el primero, la otra se pone sola con lo que falta y cuadra', () => {
    const dos = con(reparte, toca('efectivo'), toca('tarjeta'));
    expect(montos(dos)).toEqual([['efectivo', 1, 0, false], ['tarjeta', 2, 0, true]]);
    expect(estado(dos)).toEqual({ tipo: 'falta_escribir', texto: 'Escribe el primer monto; el otro se pone solo.', boton: 'Falta escribir un monto' });
    expect(cuentaDelPago(dos, DOCE).boton).toEqual({ texto: 'Falta escribir un monto', listo: false });
    const cuadra = escribirMonto(dos, 'efectivo', '1000');
    expect(montos(cuadra)).toEqual([['efectivo', 1, 100000, false], ['tarjeta', 2, 110000, true]]);
    expect(cuentaDelPago(cuadra, DOCE)).toMatchObject({
      estado: { tipo: 'cuadra', texto: 'Cuadra: los montos suman $2,100.' }, apoyo: null, boton: { texto: 'Ya pagó $2,100', listo: true }, cuadra: true,
    });
  });

  it('falta escribir, faltan, sobran y una forma en $0 (los casos falta y sobra de PRE6)', () => {
    const falta = con(reparte, toca('efectivo'), toca('tarjeta'), escribe('efectivo', '1000'), escribe('tarjeta', '1000'));
    expect(estado(falta)).toEqual({ tipo: 'faltan', texto: 'Faltan $100 para completar los $2,100.', boton: 'Faltan $100' });
    const sobra = con(reparte, toca('efectivo'), toca('tarjeta'), escribe('efectivo', '1500'), escribe('tarjeta', '1000'));
    expect(estado(sobra)).toEqual({ tipo: 'sobran', texto: 'Sobran $400: revisa los montos.', boton: 'Sobran $400' });
    const sobraSola = con(reparte, toca('efectivo'), toca('tarjeta'), escribe('efectivo', '3000'));
    expect(montos(sobraSola)[1]).toEqual(['tarjeta', 2, 0, true]);
    expect(estado(sobraSola)).toMatchObject({ tipo: 'sobran', texto: 'Sobran $900: revisa los montos.' });
    const enCero = con(reparte, toca('efectivo'), toca('tarjeta'), escribe('efectivo', '2100'));
    expect(estado(enCero)).toEqual({ tipo: 'en_cero', texto: 'Una forma quedó en $0: baja la otra o quítala.', boton: 'Revisa los montos' });
    const sinLaSola = con(reparte, toca('efectivo'), toca('tarjeta'), escribe('tarjeta', '2100'));
    expect(estado(sinLaSola)).toEqual({ tipo: 'falta_escribir', texto: 'Falta escribir un monto.', boton: 'Falta escribir un monto' });
    for (const e of [falta, sobra, sobraSola, enCero, sinLaSola]) expect(cuentaDelPago(e, DOCE)).toMatchObject({ cuadra: false, boton: { listo: false } });
  });

  it('tres formas: lo recién tocado, cuadra con la tercera sola, y escritas a mano que suman de más o de menos', () => {
    const tres = con(reparte, toca('efectivo'), toca('tarjeta'), toca('transferencia'));
    expect(estado(tres)?.texto).toBe('Escribe los dos primeros; el otro se pone solo.');
    expect(estado(escribirMonto(tres, 'efectivo', '500'))?.texto).toBe('Escribe los dos primeros; el otro se pone solo.');
    const cuadra = con(reparte, toca('efectivo'), toca('tarjeta'), toca('transferencia'), escribe('efectivo', '500'), escribe('tarjeta', '1000'));
    expect(montos(cuadra)).toEqual([['efectivo', 1, 50000, false], ['tarjeta', 2, 100000, false], ['transferencia', 3, 60000, true]]);
    expect(cuentaDelPago(cuadra, DOCE).cuadra).toBe(true);
    const deMas = escribirMonto(cuadra, 'transferencia', '1000');
    expect(estado(deMas)).toMatchObject({ tipo: 'sobran', boton: 'Sobran $400' });
    const deMenos = escribirMonto(cuadra, 'transferencia', '100');
    expect(estado(deMenos)).toMatchObject({ tipo: 'faltan', boton: 'Faltan $500' });
  });

  it('la última escrita a mano y luego borrada vuelve a ponerse sola', () => {
    const aMano = con(reparte, toca('efectivo'), toca('tarjeta'), escribe('efectivo', '1000'), escribe('tarjeta', '1000'));
    expect(montos(aMano)[1]).toEqual(['tarjeta', 2, 100000, false]);
    const borrada = escribirMonto(aMano, 'tarjeta', '');
    expect(montos(borrada)[1]).toEqual(['tarjeta', 2, 110000, true]);
    expect(cuentaDelPago(borrada, DOCE).cuadra).toBe(true);
  });

  it('a mano y luego ya no es la última: si ahí se borra o se reescribe, al volver a ser la última se pone sola; sin tocarla, conserva lo suyo', () => {
    const tres = con(reparte, toca('efectivo'), toca('tarjeta'), escribe('efectivo', '1000'), escribe('tarjeta', '1000'), toca('transferencia'));
    expect(tres.aMano).toEqual({ tarjeta: true });
    for (const texto of ['', '600']) {
      const e = tocarForma(escribirMonto(tres, 'tarjeta', texto), 'transferencia');
      expect(montos(e), texto).toEqual([['efectivo', 1, 100000, false], ['tarjeta', 2, 110000, true]]);
      expect(cuentaDelPago(e, DOCE).cuadra, texto).toBe(true);
    }
    const sinTocarla = tocarForma(tres, 'transferencia');
    expect(montos(sinTocarla)).toEqual([['efectivo', 1, 100000, false], ['tarjeta', 2, 100000, false]]);
    expect(estado(sinTocarla)).toMatchObject({ tipo: 'faltan', boton: 'Faltan $100' });
  });

  it('quitar la de en medio con montos escritos: las otras se quedan con lo suyo y la última se sigue poniendo sola', () => {
    const tres = con(reparte, toca('efectivo'), toca('tarjeta'), toca('transferencia'), escribe('efectivo', '500'), escribe('tarjeta', '1000'));
    const sinTarjeta = tocarForma(tres, 'tarjeta');
    expect(sinTarjeta.montos).toEqual({ efectivo: '500' });
    expect(montos(sinTarjeta)).toEqual([['efectivo', 1, 50000, false], ['transferencia', 2, 160000, true]]);
    expect(cuentaDelPago(sinTarjeta, DOCE).cuadra).toBe(true);
    // Quitar la última: la de en medio pasa a ser la última y se pone sola (no se escribió siendo la última).
    expect(montos(tocarForma(tres, 'transferencia'))).toEqual([['efectivo', 1, 50000, false], ['tarjeta', 2, 160000, true]]);
  });

  it('el número sigue el orden del toque, no el de las formas', () => {
    const e = con(reparte, toca('transferencia'), toca('efectivo'), escribe('transferencia', '100'));
    expect(montos(e)).toEqual([['transferencia', 1, 10000, false], ['efectivo', 2, 200000, true]]);
  });

  it('precio con centavos: con una forma va exacto; con dos, la que se pone sola lleva los centavos', () => {
    const precio = 145050; // un precio viejo: $1,450.50
    expect(pagoParaEnviar(con(toca('efectivo')), precio)).toEqual({ cortesia: false, precioVisto: precio, pagos: [{ method: 'efectivo', amountCents: precio }] });
    const dos = con(reparte, toca('efectivo'), toca('tarjeta'), escribe('efectivo', '1000'));
    expect(montos(dos, precio)).toEqual([['efectivo', 1, 100000, false], ['tarjeta', 2, 45050, true]]);
    expect(pagoParaEnviar(dos, precio)).toEqual({
      cortesia: false, precioVisto: precio, pagos: [{ method: 'efectivo', amountCents: 100000 }, { method: 'tarjeta', amountCents: 45050 }],
    });
  });
});

describe('pagoParaEnviar (lo único que arma el pago que se manda)', () => {
  it('cortesía, una forma y repartido en el orden del toque; null mientras no cuadre o sin forma', () => {
    expect(pagoParaEnviar(PAGO_VACIO, DOCE)).toBeNull();
    expect(pagoParaEnviar(elegirCortesia(PAGO_VACIO, true), DOCE)).toEqual({ cortesia: true });
    expect(pagoParaEnviar(con(toca('transferencia')), DOCE)).toEqual({ cortesia: false, precioVisto: DOCE, pagos: [{ method: 'transferencia', amountCents: DOCE }] });
    expect(pagoParaEnviar(con(reparte, toca('tarjeta'), toca('efectivo'), escribe('tarjeta', '600')), DOCE)).toEqual({
      cortesia: false, precioVisto: DOCE, pagos: [{ method: 'tarjeta', amountCents: 60000 }, { method: 'efectivo', amountCents: 150000 }],
    });
    for (const e of [
      con(reparte, toca('efectivo'), toca('tarjeta')),
      con(reparte, toca('efectivo'), toca('tarjeta'), escribe('efectivo', '2100')),
      con(reparte, toca('efectivo'), toca('tarjeta'), escribe('efectivo', '1000'), escribe('tarjeta', '1000')),
      con(reparte, toca('efectivo'), toca('tarjeta'), escribe('efectivo', '1500'), escribe('tarjeta', '1000')),
    ]) expect(pagoParaEnviar(e, DOCE)).toBeNull();
    expect(pagoParaEnviar(con(toca('efectivo')), 0)).toBeNull(); // el servidor no acepta un pago de $0
  });

  it('el precio cambia con todos los montos escritos a mano: dice cuánto falta o sobra y no sale ningún pago', () => {
    const aMano = con(reparte, toca('efectivo'), toca('tarjeta'), escribe('efectivo', '1000'), escribe('tarjeta', '1100'));
    expect(pagoParaEnviar(aMano, DOCE)).not.toBeNull();
    expect(cuentaDelPago(aMano, 230000)).toMatchObject({ estado: { tipo: 'faltan', texto: 'Faltan $200 para completar los $2,300.' }, boton: { texto: 'Faltan $200', listo: false } });
    expect(pagoParaEnviar(aMano, 230000)).toBeNull();
    expect(cuentaDelPago(aMano, 200000)).toMatchObject({ estado: { tipo: 'sobran', texto: 'Sobran $100: revisa los montos.' }, boton: { texto: 'Sobran $100', listo: false } });
    expect(pagoParaEnviar(aMano, 200000)).toBeNull();
  });

  it('con una forma repetida no sale ningún pago, aunque la suma cuadre', () => {
    const repetida: EstadoPago = { formas: ['efectivo', 'efectivo'], montos: { efectivo: '1050' }, aMano: { efectivo: true }, cortesia: false, repartir: true };
    expect(cuentaDelPago(repetida, DOCE).cuadra).toBe(true);
    expect(pagoParaEnviar(repetida, DOCE)).toBeNull();
  });

  it('nunca devuelve un pago que no sume el precio: 3000 estados al azar (con semilla) y el servidor acepta todos los que salen', () => {
    // mulberry32: siempre los mismos estados, para que un fallo se pueda repetir.
    let s = 2026;
    const azar = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const de = <T,>(xs: readonly T[]) => xs[Math.floor(azar() * xs.length)];
    const PRECIOS = [15000, 60000, DOCE, 340000, 145050, 100, 9999900];
    const ESCRITOS = ['', '0', '1', '500', '1000', '1100', '2100', '$1,200', '12.50', '9999999', 'abc', '-300'];
    let salieron = 0;
    for (let i = 0; i < 3000; i++) {
      const precio = de(PRECIOS);
      let e = PAGO_VACIO;
      for (let j = 0, n = 1 + Math.floor(azar() * 8); j < n; j++) {
        const x = azar();
        e = x < 0.4 ? tocarForma(e, de(FORMAS)) : x < 0.8 ? escribirMonto(e, de(FORMAS), de(ESCRITOS)) : x < 0.9 ? elegirReparto(e, azar() < 0.8) : elegirCortesia(e, azar() < 0.5);
      }
      const p = pagoParaEnviar(e, precio);
      expect(p !== null).toBe(cuentaDelPago(e, precio).boton.listo);
      if (p === null || p.cortesia) continue;
      salieron++;
      expect(pagoSchema.safeParse(p).success).toBe(true);
      expect(p.precioVisto).toBe(precio);
      expect(p.pagos.reduce((suma, x) => suma + x.amountCents, 0)).toBe(precio);
      expect(p.pagos.every((x) => Number.isInteger(x.amountCents) && x.amountCents > 0)).toBe(true);
      expect(p.pagos.map((x) => x.method)).toEqual(e.formas);
    }
    expect(salieron).toBeGreaterThan(100);
  });
});

describe('ofreceCortesia (D-51)', () => {
  it('solo con su permiso y mientras no esté repartido ni prendido el reparto (con una forma elegida, sí)', () => {
    expect(ofreceCortesia(PAGO_VACIO, false)).toBe(false);
    expect(ofreceCortesia(PAGO_VACIO, true)).toBe(true);
    expect(ofreceCortesia(con(toca('efectivo')), true)).toBe(true);
    expect(ofreceCortesia(con(reparte, toca('efectivo'), toca('tarjeta')), true)).toBe(false);
    // Con el reparto prendido no sale, aunque haya una forma o ninguna (crítica 1, 2026-12-15).
    expect(ofreceCortesia(con(reparte), true)).toBe(false);
    expect(ofreceCortesia(con(toca('efectivo'), reparte), true)).toBe(false);
  });
});
