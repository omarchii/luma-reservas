import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { auditLog, folioCounter, receipt, setting } from '@/db/schema';
import { CambioMientrasError, marcaDe } from '@/lib/ajustes/marca';
import { cambiarCobrosYRecibos, formasParaCobrar, leerCobrosYRecibos, type CambioCobros } from '@/lib/caja/ajustes';
import { cambiarCobroEnLinea } from '@/lib/compra/ajuste-cobro';
import { guardarCobroEnLineaTx } from '@/lib/compra/encender';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { formatoFolio } from '@/lib/dinero/folio';
import { leerRecibo } from '@/lib/dinero/recibo';
import { DEFAULT_REGLAS_DINERO, REGLAS_DINERO_KEY, getReglasDinero } from '@/lib/dinero/reglas';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { fullAddress } from '@/lib/settings/address';
import { getSetting } from '@/lib/settings/service';
import { at, makeStudent, makeStudio } from '../helpers/booking';
import { ventaDeCajaDePrueba } from '../helpers/dinero';
import { makeEquipo } from '../helpers/equipo';
import { startRealPostgres } from './helpers';
import { overlapTools, reason } from './overlap';

/* Ajustes › Cobros y recibos (3c, S6): formas, terminal, IVA, razón social y cómo empieza el número de recibo. */
let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let recepcion: Equipo;
let gerencia: Equipo;
const NOW = at('2026-11-23', '10:00');
const { conCambioEnMedio, overlap } = overlapTools(() => ctx);

beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
  recepcion = await makeEquipo(ctx.db, 'recepcion');
  gerencia = await makeEquipo(ctx.db, 'duena');
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

const guardado = async () => (await ctx.db.select().from(setting).where(eq(setting.key, REGLAS_DINERO_KEY)))[0];
const bitacora = () => ctx.db.select().from(auditLog).where(eq(auditLog.action, 'cobros.cambiar'));
const bloqueaLaFila = (tx: Tx) => tx.select().from(setting).where(eq(setting.key, REGLAS_DINERO_KEY)).for('update');
/** El cambio de una hoja, con la marca de lo que hay ahora: lo que manda la pantalla recién leída. */
type SinMarca<T> = T extends unknown ? Omit<T, 'marca'> : never;
const cambia = async (c: SinMarca<CambioCobros>) =>
  cambiarCobrosYRecibos(ctx.db, gerencia, { ...c, marca: (await leerCobrosYRecibos(ctx.db, gerencia)).marcas[c.hoja] } as CambioCobros, NOW);
/** Deja la fila como se diga (o sin fila), sin pasar por el servicio. */
const deja = async (value?: unknown) => {
  await ctx.db.delete(setting).where(eq(setting.key, REGLAS_DINERO_KEY));
  if (value !== undefined) await ctx.db.insert(setting).values({ key: REGLAS_DINERO_KEY, value });
};

describe('Ajustes › Cobros y recibos', () => {
  it('arranca con las tres formas, IVA incluido del 16, sin razón social y el folio que sigue; sin su permiso, ni se lee', async () => {
    const r = await leerCobrosYRecibos(ctx.db, gerencia);
    expect(r).toMatchObject({ formas: ['efectivo', 'terminal', 'transferencia'], terminal: '', iva: { modo: 'incluido', tasa: 16 }, fiscal: { razonSocial: '', rfc: '' }, prefijo: 'L-', siguiente: 1 });
    // El estudio, como sale en el recibo, para la muestra.
    expect(r.estudio.nombre).toBe((await getReglasDinero(ctx.db)).recibo.nombre);
    expect(r.estudio.direccion).toHaveLength(2);
    expect(r.estudio.direccion.join(', ')).toBe(fullAddress((await getSetting(ctx.db, 'direccion'))?.value ?? SEED_SETTINGS.direccion));
    expect(Object.keys(r.marcas).sort()).toEqual(['fiscal', 'folio', 'formas', 'iva', 'terminal']);
    await expect(leerCobrosYRecibos(ctx.db, recepcion)).rejects.toThrow(SIN_PERMISO);
    await expect(cambiarCobrosYRecibos(ctx.db, recepcion, { hoja: 'folio', prefijo: 'A-', marca: r.marcas.folio }, NOW)).rejects.toThrow(SIN_PERMISO);
    // Leer no escribe nada.
    expect(await guardado()).toBeUndefined();
  });

  it('guarda una hoja a la vez sin mover las demás, y guardar lo mismo no escribe', async () => {
    await cambia({ hoja: 'formas', formas: ['transferencia', 'efectivo'] });
    await cambia({ hoja: 'terminal', terminal: '  Clip ' });
    await cambia({ hoja: 'iva', modo: 'desglosado', tasa: 8 });
    await cambia({ hoja: 'fiscal', razonSocial: 'Estudio Prueba SA de CV', rfc: 'epr201119ab1' });
    const r = await cambia({ hoja: 'folio', prefijo: 'cun-' });
    expect(r).toMatchObject({ formas: ['efectivo', 'transferencia'], terminal: 'Clip', iva: { modo: 'desglosado', tasa: 8 }, fiscal: { razonSocial: 'Estudio Prueba SA de CV', rfc: 'EPR201119AB1' }, prefijo: 'CUN-', siguiente: 1 });
    expect(r).toEqual(await leerCobrosYRecibos(ctx.db, gerencia)); // con las marcas nuevas
    const { version, updatedBy } = await guardado();
    expect(updatedBy).toBe(gerencia.id);
    expect((await bitacora()).map((b) => b.entityId).sort()).toEqual(['fiscal', 'folio', 'formas', 'iva', 'terminal']);
    await cambia({ hoja: 'folio', prefijo: 'CUN-' });
    await cambia({ hoja: 'formas', formas: ['transferencia', 'efectivo'] });
    expect((await guardado()).version).toBe(version);
    expect(await bitacora()).toHaveLength(5);
    // Para las hojas de Caja, sin permiso propio: lo que está encendido, en el orden de siempre.
    expect(await formasParaCobrar(ctx.db)).toEqual({ formas: ['efectivo', 'transferencia'], nombreTerminal: 'Clip' });
  });

  it('si alguien cambió esa hoja mientras tanto, no guarda y devuelve lo de ahora; otra hoja no estorba y quien lo dejó igual no choca', async () => {
    const visto = await leerCobrosYRecibos(ctx.db, gerencia);
    const ahora = await cambia({ hoja: 'iva', modo: 'incluido', tasa: 10 });
    const { version } = await guardado();
    const viejo = { hoja: 'iva', modo: 'incluido', tasa: 12, marca: visto.marcas.iva } as const;
    const err = await cambiarCobrosYRecibos(ctx.db, gerencia, viejo, NOW).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(CambioMientrasError);
    expect((err as CambioMientrasError).actual).toEqual(ahora);
    expect((await guardado()).version).toBe(version);
    // Quien quería dejarlo justo así no choca, aunque su marca sea vieja.
    expect(await cambiarCobrosYRecibos(ctx.db, gerencia, { ...viejo, tasa: 10 }, NOW)).toEqual(ahora);
    // Con la marca de ahora, sí; y las formas, que nadie tocó, con la suya de antes.
    await cambiarCobrosYRecibos(ctx.db, gerencia, { ...viejo, marca: ahora.marcas.iva }, NOW);
    expect(await cambiarCobrosYRecibos(ctx.db, gerencia, { hoja: 'formas', formas: ['efectivo'], marca: visto.marcas.formas }, NOW)).toMatchObject({ formas: ['efectivo'], iva: { modo: 'incluido', tasa: 12 } });
  });

  it('dos a la vez sobre la misma hoja: gana la primera y la otra recibe cómo quedó (la marca se mira con la fila bloqueada)', async () => {
    const { marcas } = await leerCobrosYRecibos(ctx.db, gerencia);
    const con = (terminal: string) => () => cambiarCobrosYRecibos(ctx.newDb(), gerencia, { hoja: 'terminal', terminal, marca: marcas.terminal }, NOW);
    const r = await overlap<unknown>(bloqueaLaFila, [con('Uno'), con('Dos')], { inOrder: true });
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'rejected']);
    expect(reason(r[1])).toMatchObject({ code: 'conflict', actual: { terminal: 'Uno', marcas: { terminal: marcaDe('Uno') } } });
    expect((await leerCobrosYRecibos(ctx.db, gerencia)).terminal).toBe('Uno');
  });

  it('lo que no se puede: ninguna forma, una repetida, tasa de 101, razón social sin RFC, RFC mal, número largo o el de las devoluciones, o sin marca', async () => {
    const antes = await guardado();
    const no = (c: SinMarca<CambioCobros>) => expect(cambia(c)).rejects;
    await no({ hoja: 'formas', formas: [] }).toThrow('Deja al menos una prendida.');
    await no({ hoja: 'formas', formas: ['efectivo', 'efectivo'] }).toThrow('Revisa los datos.');
    await no({ hoja: 'formas', formas: ['traspaso'] as never }).toThrow('Revisa los datos.');
    await no({ hoja: 'iva', modo: 'incluido', tasa: 101 }).toThrow('No puede pasar de 100 %.');
    for (const tasa of [16.5, -1, Number.NaN]) await no({ hoja: 'iva', modo: 'incluido', tasa }).toThrow('Revisa los datos.');
    await no({ hoja: 'fiscal', razonSocial: 'Estudio Prueba', rfc: ' ' }).toThrow('Falta el RFC');
    await no({ hoja: 'fiscal', razonSocial: ' ', rfc: 'EPR201119AB1' }).toThrow('Falta la razón social');
    for (const rfc of ['EPR2011', 'EPR-201119-AB1', 'EPR201119AB12']) await no({ hoja: 'fiscal', razonSocial: 'Estudio Prueba', rfc }).toThrow('Revisa el RFC: lleva 12 o 13 letras y números.');
    await no({ hoja: 'fiscal', razonSocial: 'x'.repeat(81), rfc: 'EPR201119AB1' }).toThrow('Revisa los datos.');
    for (const prefijo of ['LUMACUN', '', '-', 'L 1', 'Ñ-']) await no({ hoja: 'folio', prefijo }).toThrow('Revisa los datos.');
    for (const prefijo of ['d-', 'D', '-D', 'D1']) await no({ hoja: 'folio', prefijo }).toThrow('Las devoluciones ya empiezan con «D-». Elige otro.');
    await no({ hoja: 'terminal', terminal: 'x'.repeat(25) }).toThrow('Revisa los datos.');
    await expect(cambiarCobrosYRecibos(ctx.db, gerencia, { hoja: 'folio', prefijo: 'A-' } as CambioCobros, NOW)).rejects.toThrow('Revisa los datos.');
    expect(await guardado()).toEqual(antes);
  });

  it('en el tope sí se guarda; el RFC, de persona moral o física; y los dos datos vacíos dejan de salir', async () => {
    expect(await cambia({ hoja: 'terminal', terminal: 'x'.repeat(24) })).toMatchObject({ terminal: 'x'.repeat(24) });
    expect(await cambia({ hoja: 'fiscal', razonSocial: 'x'.repeat(80), rfc: 'ñ&p201119ab1' })).toMatchObject({ fiscal: { razonSocial: 'x'.repeat(80), rfc: 'Ñ&P201119AB1' } });
    expect(await cambia({ hoja: 'fiscal', razonSocial: 'Persona Prueba', rfc: 'PEGJ800101AB1' })).toMatchObject({ fiscal: { razonSocial: 'Persona Prueba', rfc: 'PEGJ800101AB1' } });
    expect(await cambia({ hoja: 'fiscal', razonSocial: '', rfc: '' })).toMatchObject({ fiscal: { razonSocial: '', rfc: '' } });
    expect(await cambia({ hoja: 'folio', prefijo: 'DE-' })).toMatchObject({ prefijo: 'DE-' }); // otra letra además de la D: no se confunde
    expect(await cambia({ hoja: 'iva', modo: 'desglosado', tasa: 0 })).toMatchObject({ iva: { modo: 'desglosado', tasa: 0 } });
    expect(await cambia({ hoja: 'iva', modo: 'desglosado', tasa: 100 })).toMatchObject({ iva: { modo: 'desglosado', tasa: 100 } });
  });

  it('lo guardado que ya pasaba del tope no impide cambiar otra hoja, ni el RFC de la suya, y se queda como estaba', async () => {
    const terminal = 'T'.repeat(40);
    const razonSocial = 'R'.repeat(150);
    await deja({ ...DEFAULT_REGLAS_DINERO, caja: { ...DEFAULT_REGLAS_DINERO.caja, nombreTerminal: terminal }, recibo: { ...DEFAULT_REGLAS_DINERO.recibo, razonSocial, rfc: 'EPR201119AB1' } });
    await cambia({ hoja: 'iva', modo: 'no_mostrar', tasa: 16 });
    await cambia({ hoja: 'formas', formas: ['efectivo'] });
    await cambia({ hoja: 'terminal', terminal }); // ya está así
    expect(await cambia({ hoja: 'fiscal', razonSocial, rfc: 'EPR201119AB2' })).toMatchObject({ formas: ['efectivo'], terminal, iva: { modo: 'no_mostrar' }, fiscal: { razonSocial, rfc: 'EPR201119AB2' } });
    await expect(cambia({ hoja: 'terminal', terminal: 'U'.repeat(40) })).rejects.toThrow('Revisa los datos.');
  });
});

describe('a la vez que «Cobro en línea», que escribe la misma fila', () => {
  it('con la fila puesta, cada quien guarda lo suyo y no se pisan', async () => {
    const { marcas } = await leerCobrosYRecibos(ctx.db, gerencia);
    const r = await overlap<unknown>(
      bloqueaLaFila,
      [
        () => cambiarCobrosYRecibos(ctx.newDb(), gerencia, { hoja: 'iva', modo: 'incluido', tasa: 11, marca: marcas.iva }, NOW),
        () => cambiarCobroEnLinea(ctx.newDb(), gerencia, { minutosCobro: 45 }, NOW),
        () => cambiarCobrosYRecibos(ctx.newDb(), gerencia, { hoja: 'terminal', terminal: 'Terminal 2', marca: marcas.terminal }, NOW),
      ],
    );
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled']);
    expect(await getReglasDinero(ctx.db)).toMatchObject({ iva: { modo: 'incluido', tasa: 11 }, enLinea: { minutosCobro: 45 }, caja: { nombreTerminal: 'Terminal 2' } });
  });

  // Sin fila no hay qué bloquear: la primera la pone y la otra espera a que termine.
  const fiscal = async () => ({ hoja: 'fiscal', razonSocial: 'Estudio Prueba', rfc: 'EPR201119AB1', marca: (await leerCobrosYRecibos(ctx.db, gerencia)).marcas.fiscal }) as const;
  const lasDos = { enLinea: { minutosCobro: 50 }, recibo: { razonSocial: 'Estudio Prueba', rfc: 'EPR201119AB1', prefijoPagos: 'L-' }, caja: DEFAULT_REGLAS_DINERO.caja };

  it('sin la fila todavía, «Cobro en línea» la pone y aún no termina: esta espera y suma lo suyo', async () => {
    await deja();
    const cambio = await fiscal();
    const r = await overlap<unknown>(
      (tx) => guardarCobroEnLineaTx(tx, gerencia, (ahora) => ({ ...ahora, minutosCobro: 50 }), NOW, process.env),
      [() => cambiarCobrosYRecibos(ctx.newDb(), gerencia, cambio, NOW)],
    );
    expect(r.map((x) => (x.status === 'rejected' ? x.reason : 'bien'))).toEqual(['bien']);
    expect(await getReglasDinero(ctx.db)).toMatchObject(lasDos);
  });

  it('sin la fila todavía, las dos llegan a ponerla a la vez: nada se pierde ni truena', async () => {
    await deja();
    const cambio = await fiscal();
    // Nadie puede escribir en la tabla hasta soltarla: las dos llegan a poner la fila sin que exista.
    const r = await overlap<unknown>(
      (tx) => tx.execute('lock table setting in share mode'),
      [() => cambiarCobrosYRecibos(ctx.newDb(), gerencia, cambio, NOW), () => cambiarCobroEnLinea(ctx.newDb(), gerencia, { minutosCobro: 50 }, NOW)],
    );
    expect(r.map((x) => (x.status === 'rejected' ? x.reason : 'bien'))).toEqual(['bien', 'bien']);
    expect(await getReglasDinero(ctx.db)).toMatchObject(lasDos);
  });

  it('sin la fila todavía, dos sobre la misma hoja: la segunda recibe cómo quedó', async () => {
    await deja();
    const { marcas } = await leerCobrosYRecibos(ctx.db, gerencia);
    const con = (prefijo: string) => () => cambiarCobrosYRecibos(ctx.newDb(), gerencia, { hoja: 'folio', prefijo, marca: marcas.folio }, NOW);
    const r = await overlap<unknown>((tx) => tx.execute('lock table setting in share mode'), [con('A-'), con('B-')]);
    const [bien, mal] = [r.filter((x) => x.status === 'fulfilled'), r.filter((x) => x.status === 'rejected')];
    expect([bien.length, mal.length]).toEqual([1, 1]);
    expect(reason(mal[0])).toMatchObject({ code: 'conflict', actual: { prefijo: (await leerCobrosYRecibos(ctx.db, gerencia)).prefijo } });
  });
});

describe('lo ya emitido y el folio que sigue', () => {
  const recibosDe = (saleId: string) => ctx.db.select().from(receipt).where(and(eq(receipt.saleId, saleId), eq(receipt.kind, 'pago')));

  it('un recibo ya hecho no cambia con ninguna hoja; el siguiente ya sale así, con el número que sigue', async () => {
    await deja();
    const ana = await makeStudent(ctx.db, 'Ana Recibo');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', conRecibo: true, now: NOW });
    const [uno] = await recibosDe(v.saleId);
    await cambia({ hoja: 'fiscal', razonSocial: 'Estudio Prueba', rfc: 'EPR201119AB1' });
    await cambia({ hoja: 'iva', modo: 'no_mostrar', tasa: 16 });
    expect(await cambia({ hoja: 'folio', prefijo: 'B-' })).toMatchObject({ prefijo: 'B-', siguiente: uno.number + 1 });
    expect(await recibosDe(v.saleId)).toEqual([uno]);
    const w = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', conRecibo: true, now: NOW });
    expect(w.recibo!.folio).toBe(formatoFolio('B-', uno.number + 1));
    expect(leerRecibo((await recibosDe(w.saleId))[0].snapshot)).toMatchObject({ folio: w.recibo!.folio, estudio: { razonSocial: 'Estudio Prueba', rfc: 'EPR201119AB1' }, iva: { modo: 'no_mostrar' } });
    // Volver al de antes sigue la cuenta: el número nunca se repite, tampoco con el mismo comienzo.
    await cambia({ hoja: 'folio', prefijo: 'L-' });
    expect((await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', conRecibo: true, now: NOW })).recibo!.folio).toBe(formatoFolio('L-', uno.number + 2));
  });

  it('si alguien vende justo mientras cambia: el cambio no espera a la venta, ella sale con el de antes y la siguiente con el nuevo, sin saltarse números', async () => {
    const [ana, bea] = [await makeStudent(ctx.db, 'Ana Mientras'), await makeStudent(ctx.db, 'Bea Mientras')];
    const vende = (studentId: string) => () => ventaDeCajaDePrueba(ctx.newDb(), { studentId, typeKey: '3', conRecibo: true, now: NOW });
    const { siguiente } = await leerCobrosYRecibos(ctx.db, gerencia);
    // La venta de Ana ya leyó los ajustes y espera su número cuando Gerencia guarda.
    const r = await conCambioEnMedio(
      (tx) => tx.select().from(folioCounter).where(eq(folioCounter.kind, 'pago')).for('update'),
      [vende(ana)],
      () => cambia({ hoja: 'folio', prefijo: 'N-' }),
      [vende(bea)],
    );
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value.recibo!.folio : x.reason))).toEqual([formatoFolio('L-', siguiente), formatoFolio('N-', siguiente + 1)]);
    expect(await leerCobrosYRecibos(ctx.db, gerencia)).toMatchObject({ prefijo: 'N-', siguiente: siguiente + 2 });
  });
});
