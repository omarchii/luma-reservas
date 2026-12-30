import { randomUUID } from 'node:crypto';
import { asc, eq, like } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, nominaFrecuencia, nominaRegla, nominaSueldo, nominaSueldoPeriodo, nominaTarifa, setting, teamMember } from '@/db/schema';
import { studioDate } from '@/lib/booking/time';
import type { Equipo } from '@/lib/equipo/acceso';
import { UserFacingError } from '@/lib/errors';
import { cambiarFrecuencia, empezar, inicioSugerido, moverInicio, ponerAjuste, quitarCambio, verAjuste, verCambio, verQuitarCambio } from '@/lib/nomina/ajustes';
import { REGLAS_NOMINA_KEY, getReglasNomina } from '@/lib/nomina/ajustes-guardados';
import { calendarioDe, cuentaDePeriodo, leerBase, periodosAbiertos } from '@/lib/nomina/leer';
import { periodoEn, periodosHasta } from '@/lib/nomina/periodos';
import { ponerSueldo } from '@/lib/nomina/sueldos';
import type { Ajustes, Cada, PeriodoN } from '@/lib/nomina/tipos';
import { at, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { EMPIEZA, bono, cambiarVisto, cerrarDePrueba, clase, empezado, escritasEnBitacora, otraCoach, quienCobra, regla, sinCandado, sueldo, tarifa } from './helpers/nomina';

/* Empezar, el periodo y los dos ajustes del pago a coaches (spec 4c §4.2, §7 y §17; pruebas 8 y 9 de §12). El 1 de enero de 2027 es viernes. */

const EL5 = at('2027-01-05', '10:00');
const EL16 = at('2027-01-16', '10:00');
const quien = { por: 'Ana', porId: 'prueba', createdAt: EL5 };

let db: Db;
let st: Studio;
let gaby: string;
let e: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  st = await makeStudio(db);
  gaby = st.coachId;
  e = await quienCobra(db);
});

const falla = (codigo: string, datos?: unknown) => expect.objectContaining(datos === undefined ? { codigo } : { codigo, datos });
const frecuencias = async () => (await db.select().from(nominaFrecuencia).orderBy(asc(nominaFrecuencia.orden))).map((f) => [f.coachId === gaby ? 'Gaby' : f.coachId ? 'otra' : 'todas', f.cada, f.desde]);
const bitacora = async () => (await db.select().from(auditLog).where(like(auditLog.action, 'nomina.%')).orderBy(asc(auditLog.createdAt))).map((a) => [a.action, a.summary]);
const idDe = async (coachId: string | null, desde: string) => (await db.select().from(nominaFrecuencia)).find((f) => f.coachId === coachId && f.desde === desde)!.id;
const periodosDe = async (coachId: string | null, dia: string) => periodosHasta(calendarioDe(await leerBase(db)), coachId, dia).map((p) => `${p.desde.slice(5)}/${p.hasta.slice(5)}${p.cada[0]}${p.corto ? '*' : ''}`);
/** El periodo de una coach en un día, con su cuenta. */
async function suya(coachId: string, dia: string) {
  const base = await leerBase(db);
  const p = periodoEn(calendarioDe(base), coachId, dia)!;
  return (await cuentaDePeriodo(db, base, p, EL16)).coaches.find((c) => c.coachId === coachId)!;
}
const sueldoEl = async (coachId: string, dia: string) => {
  const c = await suya(coachId, dia);
  return c.frenos.some((f) => f.tipo === 'falta_sueldo') ? 'falta' : c.sueldoCents;
};
const escrito = async (coachId: string, p: Pick<PeriodoN, 'desde' | 'hasta' | 'cada'>, cents: number) =>
  (await db.insert(nominaSueldoPeriodo).values({ ...quien, coachId, desde: p.desde, hasta: p.hasta, cada: p.cada, cents, deCents: 300000, fuera: '' }).returning({ id: nominaSueldoPeriodo.id }))[0].id;
const TODAS_A_SEMANA = { coachId: null, cada: 'semana', desde: 'siguiente' } as const;

it('un sueldo que empieza a media semana, después de «Sin sueldo»: sale por escribir, y falta desde esa semana', async () => {
  await empezado(db);
  await sueldo(db, gaby, 300000);
  await sueldo(db, gaby, null, { desde: '2027-01-16' });
  await sueldo(db, gaby, 320000, { desde: '2027-02-16' });
  expect((await verCambio(db, e, TODAS_A_SEMANA, EL5)).porEscribir).toEqual([{ coachId: gaby, nombre: 'Gaby' }]);
  await cambiarVisto(db, e, TODAS_A_SEMANA, EL5);
  // El 16 de febrero es martes: la semana del 15 ya lo trae.
  expect([await sueldoEl(gaby, '2027-01-18'), await sueldoEl(gaby, '2027-02-14'), await sueldoEl(gaby, '2027-02-15'), await sueldoEl(gaby, '2027-02-22')]).toEqual([0, 0, 'falta', 'falta']);
  await ponerSueldo(db, e, { coachId: gaby, cada: 'semana', cents: 160000 }, EL16);
  expect((await suya(gaby, '2027-02-15')).frenos).toEqual([{ tipo: 'falta_cuanto', coachId: gaby }]);
  expect(await sueldoEl(gaby, '2027-02-22')).toBe(160000);
});

describe('el permiso', () => {
  it('sin «editar» no se guarda nada; sin «ver» no se lee nada', async () => {
    await empezado(db);
    await db.insert(nominaFrecuencia).values({ ...quien, coachId: gaby, cada: 'semana', desde: '2027-01-16' });
    const id = await idDe(gaby, '2027-01-16');
    const [ver, nada] = [await quienCobra(db, 'ver', 'Vero'), await quienCobra(db, 'nada', 'Nada')];
    for (const quienEs of [ver, nada]) {
      for (const f of [
        () => empezar(db, quienEs, { inicio: EMPIEZA, cada: 'semana' }, EL5),
        () => moverInicio(db, quienEs, { inicio: '2027-01-04', vio: EMPIEZA }, EL5),
        () => cambiarVisto(db, quienEs, TODAS_A_SEMANA, EL5),
        () => quitarCambio(db, quienEs, { frecuenciaId: id, vioSueldos: [] }, EL5),
        () => ponerAjuste(db, quienEs, { ajuste: 'contarFaltas', valor: true, vio: false }, EL5),
      ]) await expect(f()).rejects.toThrow(UserFacingError);
    }
    for (const f of [() => verCambio(db, nada, TODAS_A_SEMANA, EL5), () => verQuitarCambio(db, nada, id, EL5), () => verAjuste(db, nada, {}, EL5)]) await expect(f()).rejects.toThrow(UserFacingError);
    await verCambio(db, ver, TODAS_A_SEMANA, EL5);
    await verQuitarCambio(db, ver, id, EL5);
    await verAjuste(db, ver, {}, EL5);
    expect([await frecuencias(), await bitacora()]).toEqual([[['todas', 'quincena', null], ['Gaby', 'semana', '2027-01-16']], []]);
  });
});

describe('empezar', () => {
  it('lo que sale puesto: desde que empezó la que va en curso', () => {
    expect([inicioSugerido('quincena', '2027-01-15'), inicioSugerido('quincena', '2027-01-16'), inicioSugerido('semana', '2027-01-03'), inicioSugerido('semana', '2027-01-04')]).toEqual(['2027-01-01', '2027-01-16', '2026-12-28', '2027-01-04']);
  });

  it('guarda el día y la frecuencia de todas, respeta los ajustes puestos antes y deja su renglón', async () => {
    await ponerAjuste(db, e, { ajuste: 'pagarVacias', valor: false, vio: true }, EL5);
    expect(await getReglasNomina(db)).toEqual({ inicio: null, contarFaltas: false, pagarVacias: false });
    // Un sueldo escrito antes de empezar va sin día: desde el primer periodo.
    await sueldo(db, gaby, 300000);
    await empezar(db, e, { inicio: EMPIEZA, cada: 'quincena' }, EL5);
    expect(await getReglasNomina(db)).toEqual({ inicio: EMPIEZA, contarFaltas: false, pagarVacias: false });
    expect(await frecuencias()).toEqual([['todas', 'quincena', null]]);
    expect(await db.select({ por: nominaFrecuencia.por, porId: nominaFrecuencia.porId, createdAt: nominaFrecuencia.createdAt }).from(nominaFrecuencia)).toEqual([{ por: 'Ana', porId: e.id, createdAt: EL5 }]);
    expect((await bitacora()).at(-1)).toEqual(['nomina.empezar', 'Empezó el pago a coaches: cuenta desde el 1 de enero, por quincena']);
    expect(await sueldoEl(gaby, '2027-01-05')).toBe(300000);
    // Dos toques: el segundo no cambia nada.
    await expect(empezar(db, e, { inicio: '2027-01-04', cada: 'semana' }, EL5)).rejects.toEqual(falla('YA_EMPEZO'));
    expect([(await getReglasNomina(db)).inicio, await frecuencias(), (await bitacora()).length]).toEqual([EMPIEZA, [['todas', 'quincena', null]], 2]);
  });

  it('con el día guardado roto pero con periodos ya escritos, no vuelve a empezar', async () => {
    const aviso = vi.spyOn(console, 'error').mockImplementation(() => {});
    await empezado(db);
    await db.update(setting).set({ value: { inicio: 'roto', contarFaltas: true, pagarVacias: true } }).where(eq(setting.key, REGLAS_NOMINA_KEY));
    await expect(empezar(db, e, { inicio: EMPIEZA, cada: 'semana' }, EL5)).rejects.toEqual(falla('YA_EMPEZO'));
    await expect(moverInicio(db, e, { inicio: '2027-01-04', vio: EMPIEZA }, EL5)).rejects.toEqual(falla('SIN_EMPEZAR'));
    // Cambiar un ajuste no borra lo que no se pudo leer.
    await ponerAjuste(db, e, { ajuste: 'contarFaltas', valor: false, vio: true }, EL5);
    expect((await db.select().from(setting).where(eq(setting.key, REGLAS_NOMINA_KEY)))[0].value).toEqual({ inicio: 'roto', contarFaltas: false, pagarVacias: true });
    aviso.mockRestore();
  });

  it('datos que no son', async () => {
    for (const i of [{ inicio: '2027-02-30', cada: 'semana' }, { inicio: '', cada: 'semana' }, { inicio: EMPIEZA, cada: 'la_de_todas' }, { inicio: EMPIEZA, cada: 'mes' }]) await expect(empezar(db, e, i as { inicio: string; cada: Cada }, EL5)).rejects.toEqual(falla('DATOS'));
    expect([await frecuencias(), await db.select().from(setting).where(eq(setting.key, REGLAS_NOMINA_KEY))]).toEqual([[], []]);
  });

  it('un año mal escrito no se guarda, y se contesta antes de tomar el candado; a dos años justos, sí', async () => {
    for (const inicio of ['0202-01-01', '2025-01-04', '2029-01-06', '9999-12-31']) await expect(empezar(sinCandado, e, { inicio, cada: 'semana' }, EL5), inicio).rejects.toEqual(falla('DATOS'));
    await empezar(db, e, { inicio: '2025-01-05', cada: 'semana' }, EL5);
    expect((await getReglasNomina(db)).inicio).toBe('2025-01-05');
    for (const inicio of ['0202-01-01', '2025-01-04', '2029-01-06', '9999-12-31']) await expect(moverInicio(sinCandado, e, { inicio, vio: '2025-01-05' }, EL5), inicio).rejects.toEqual(falla('DATOS'));
    await moverInicio(db, e, { inicio: '2029-01-05', vio: '2025-01-05' }, EL5);
    await moverInicio(db, e, { inicio: '2025-01-05', vio: '2029-01-05' }, EL5);
    expect((await getReglasNomina(db)).inicio).toBe('2025-01-05');
  });
});

describe('mover el inicio', () => {
  it('se mueven el sueldo y «N clases o más» del primer periodo; la tarifa y la regla por clase, no. Para atrás y para adelante', async () => {
    await empezado(db, { inicio: '2027-01-16' });
    await sueldo(db, gaby, 300000);
    await tarifa(db, gaby, 25000, '2027-01-16');
    await regla(db, 'n_clases', 50000, { n: 1, por: 'quincena', desde: null });
    await regla(db, 'vinieron', 1000, { n: 1, desde: '2027-01-16' });
    for (const dia of ['2027-01-05', '2027-01-20']) await clase(db, st, dia, '08:00', { vinieron: 1 });
    const antes = [await db.select().from(nominaTarifa), await db.select().from(nominaRegla), await db.select().from(nominaSueldo)];
    const partes = async (dia: string) => { const c = await suya(gaby, dia); return [c.sueldoCents, c.clasesCents, c.reglasCents]; };
    expect(await partes('2027-01-20')).toEqual([300000, 25000, 51000]);
    await moverInicio(db, e, { inicio: EMPIEZA, vio: '2027-01-16' }, EL16);
    // La clase del 5 sale sin monto, y sí da «1 clase o más».
    expect([await partes('2027-01-05'), await partes('2027-01-20')]).toEqual([[300000, 0, 50000], [300000, 25000, 51000]]);
    await moverInicio(db, e, { inicio: '2027-01-16', vio: EMPIEZA }, EL16);
    expect(await partes('2027-01-20')).toEqual([300000, 25000, 51000]);
    expect([await db.select().from(nominaTarifa), await db.select().from(nominaRegla), await db.select().from(nominaSueldo)]).toEqual(antes);
    expect(await getReglasNomina(db)).toEqual({ inicio: '2027-01-16', contarFaltas: false, pagarVacias: true });
    expect(await bitacora()).toEqual([
      ['nomina.mover_inicio', 'El pago a coaches cuenta desde el 1 de enero; antes, desde el 16 de enero'],
      ['nomina.mover_inicio', 'El pago a coaches cuenta desde el 16 de enero; antes, desde el 1 de enero'],
    ]);
  });

  it('más allá de un aumento, vale el aumento; de regreso, cada uno en su periodo', async () => {
    await empezado(db);
    await sueldo(db, gaby, 300000);
    await sueldo(db, gaby, 350000, { desde: '2027-01-16' });
    await moverInicio(db, e, { inicio: '2027-02-01', vio: EMPIEZA }, EL5);
    expect(await sueldoEl(gaby, '2027-02-05')).toBe(350000);
    await moverInicio(db, e, { inicio: EMPIEZA, vio: '2027-02-01' }, EL5);
    expect([await sueldoEl(gaby, '2027-01-05'), await sueldoEl(gaby, '2027-01-20')]).toEqual([300000, 350000]);
  });

  it('lo escrito para un periodo no se pierde y vale solo si hay uno con esas fechas', async () => {
    await empezado(db, { inicio: '2027-01-10' });
    await sueldo(db, gaby, 300000);
    await escrito(gaby, { desde: '2027-01-10', hasta: '2027-01-15', cada: 'quincena' }, 120000);
    expect(await sueldoEl(gaby, '2027-01-12')).toBe(120000);
    await moverInicio(db, e, { inicio: '2027-01-11', vio: '2027-01-10' }, EL16);
    expect(await suya(gaby, '2027-01-12')).toMatchObject({ sueldoCents: 0, frenos: [{ tipo: 'falta_cuanto' }] });
    await moverInicio(db, e, { inicio: '2027-01-10', vio: '2027-01-11' }, EL16);
    expect(await sueldoEl(gaby, '2027-01-12')).toBe(120000);
  });

  it('no deja fuera un bono: dice cuáles, del más viejo al más nuevo, y no guarda nada', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    const b9 = await bono(db, beto, '2027-01-09', 5000, 'Cubrió la puerta');
    const b8 = await bono(db, gaby, '2027-01-08', 10000, 'Abrió el estudio');
    await bono(db, gaby, '2027-01-10');
    await expect(moverInicio(db, e, { inicio: '2027-01-10', vio: EMPIEZA }, EL16)).rejects.toEqual(falla('BONO_FUERA', { bonos: [
      { id: b8, coachId: gaby, nombre: 'Gaby', dia: '2027-01-08', cents: 10000, motivo: 'Abrió el estudio' },
      { id: b9, coachId: beto, nombre: 'Beto', dia: '2027-01-09', cents: 5000, motivo: 'Cubrió la puerta' },
    ] }));
    expect([(await getReglasNomina(db)).inicio, await bitacora()]).toEqual([EMPIEZA, []]);
    await moverInicio(db, e, { inicio: '2027-01-08', vio: EMPIEZA }, EL16);
    expect((await getReglasNomina(db)).inicio).toBe('2027-01-08');
  });

  it('sin empezar, cambiado mientras lo veía, el mismo día, un día que no existe y con un cierre', async () => {
    await expect(moverInicio(db, e, { inicio: '2027-01-04', vio: EMPIEZA }, EL5)).rejects.toEqual(falla('SIN_EMPEZAR'));
    await empezado(db);
    await expect(moverInicio(db, e, { inicio: '2027-01-04', vio: '2026-12-16' }, EL5)).rejects.toEqual(falla('CAMBIO', { inicio: EMPIEZA }));
    await expect(moverInicio(db, e, { inicio: EMPIEZA, vio: EMPIEZA }, EL5)).rejects.toEqual(falla('SIN_CAMBIOS'));
    await expect(moverInicio(db, e, { inicio: '2027-02-30', vio: EMPIEZA }, EL5)).rejects.toEqual(falla('DATOS'));
    await cerrarDePrueba(db, periodoEn(calendarioDe(await leerBase(db)), null, EMPIEZA)!);
    await expect(moverInicio(db, e, { inicio: '2026-12-16', vio: EMPIEZA }, EL16)).rejects.toEqual(falla('YA_HAY_CIERRES'));
    expect([(await getReglasNomina(db)).inicio, await bitacora()]).toEqual([EMPIEZA, []]);
  });
});

describe('cambiar de semana a quincena, o al revés', () => {
  it('la de todas: desde el día siguiente a su periodo en curso, con su corto', async () => {
    await empezado(db);
    expect(await cambiarVisto(db, e, TODAS_A_SEMANA, EL5)).toEqual({ desde: '2027-01-16' });
    expect(await frecuencias()).toEqual([['todas', 'quincena', null], ['todas', 'semana', '2027-01-16']]);
    expect(await periodosDe(gaby, '2027-01-18')).toEqual(['01-01/01-15q', '01-16/01-17s*', '01-18/01-24s']);
    expect(await bitacora()).toEqual([['nomina.frecuencia', 'Cambió el periodo de todas a semana desde el 16 de enero; antes, por quincena']]);
  });

  it('de semana a quincena, el último día de la semana a las 11:59 PM y un minuto después', async () => {
    await empezado(db, { inicio: '2027-01-04', cada: 'semana' });
    const a = { coachId: null, cada: 'quincena', desde: 'siguiente' } as const;
    expect((await verCambio(db, e, a, at('2027-01-10', '23:59'))).desde).toBe('2027-01-11');
    expect((await verCambio(db, e, a, at('2027-01-11', '00:00'))).desde).toBe('2027-01-18');
    await cambiarVisto(db, e, a, at('2027-01-10', '23:59'));
    expect(await periodosDe(gaby, '2027-01-16')).toEqual(['01-04/01-10s', '01-11/01-15q*', '01-16/01-31q']);
  });

  it('una coach aparte, y de regreso cuando ya empezó: sigue el periodo de ella y las demás no se mueven', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    expect(await cambiarVisto(db, e, { coachId: gaby, cada: 'semana', desde: 'siguiente' }, EL5)).toEqual({ desde: '2027-01-16' });
    expect(await cambiarVisto(db, e, { coachId: gaby, cada: 'la_de_todas', desde: 'siguiente' }, at('2027-01-20', '10:00'))).toEqual({ desde: '2027-01-25' });
    expect(await periodosDe(gaby, '2027-02-01')).toEqual(['01-01/01-15q', '01-16/01-17s*', '01-18/01-24s', '01-25/01-31q*', '02-01/02-15q']);
    expect(await periodosDe(beto, '2027-02-01')).toEqual(['01-01/01-15q', '01-16/01-31q', '02-01/02-15q']);
    expect(await bitacora()).toEqual([
      ['nomina.frecuencia', 'Puso a Gaby por semana desde el 16 de enero; antes, con el periodo de todas'],
      ['nomina.frecuencia', 'Regresó a Gaby al periodo de todas desde el 25 de enero; antes, por semana'],
    ]);
  });

  it('uno pendiente por coach y uno de todas; una excepción con la misma frecuencia sí se puede', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    await cambiarVisto(db, e, TODAS_A_SEMANA, EL5);
    // Para que Gaby se quede en quincena.
    await cambiarVisto(db, e, { coachId: gaby, cada: 'quincena', desde: 'siguiente' }, EL5);
    await cambiarVisto(db, e, { coachId: beto, cada: 'semana', desde: 'siguiente' }, EL5);
    expect(await periodosDe(gaby, '2027-01-16')).toEqual(['01-01/01-15q', '01-16/01-31q']);
    for (const i of [TODAS_A_SEMANA, { ...TODAS_A_SEMANA, cada: 'quincena' as const }]) await expect(cambiarVisto(db, e, i, EL5)).rejects.toEqual(falla('YA_HAY_CAMBIO', { frecuenciaId: await idDe(null, '2027-01-16'), cada: 'semana', desde: '2027-01-16' }));
    await expect(cambiarVisto(db, e, { coachId: gaby, cada: 'semana', desde: 'siguiente' }, EL5)).rejects.toEqual(falla('YA_HAY_CAMBIO'));
    await expect(verCambio(db, e, { coachId: gaby, cada: 'semana' }, EL5)).rejects.toEqual(falla('YA_HAY_CAMBIO'));
    expect((await frecuencias()).length).toBe(4);
    // Ya empezado, deja pedir otro.
    expect(await cambiarVisto(db, e, { coachId: null, cada: 'quincena', desde: 'siguiente' }, EL16)).toEqual({ desde: '2027-01-18' });
  });

  it('nada que cambiar, antes del primer periodo y datos que no son', async () => {
    await expect(cambiarVisto(db, e, TODAS_A_SEMANA, EL5)).rejects.toEqual(falla('SIN_EMPEZAR'));
    await empezado(db);
    for (const desde of ['siguiente', 'inicio'] as const) {
      await expect(cambiarVisto(db, e, { coachId: null, cada: 'quincena', desde }, EL5)).rejects.toEqual(falla('SIN_CAMBIOS'));
      await expect(cambiarVisto(db, e, { coachId: gaby, cada: 'la_de_todas', desde }, EL5)).rejects.toEqual(falla('SIN_CAMBIOS'));
      await expect(cambiarVisto(db, e, { coachId: null, cada: 'la_de_todas', desde }, EL5)).rejects.toEqual(falla('DATOS'));
      for (const coachId of [randomUUID(), 'x']) await expect(cambiarVisto(db, e, { coachId, cada: 'semana', desde }, EL5)).rejects.toEqual(falla('NO_EXISTE'));
    }
    await expect(cambiarVisto(db, e, { coachId: null, cada: 'mes' as Cada, desde: 'siguiente' }, EL5)).rejects.toEqual(falla('DATOS'));
    await expect(cambiarVisto(db, e, { ...TODAS_A_SEMANA, desde: 'ya' as 'inicio' }, EL5)).rejects.toEqual(falla('DATOS'));
    const antes = at('2026-12-31', '23:59');
    await expect(cambiarVisto(db, e, TODAS_A_SEMANA, antes)).rejects.toEqual(falla('NO_HA_EMPEZADO'));
    expect(await cambiarVisto(db, e, { ...TODAS_A_SEMANA, desde: 'inicio' }, antes)).toEqual({ desde: EMPIEZA });
  });

  it('sin ningún cierre, desde el inicio: reemplaza lo que hubiera de ella, con lo que decía', async () => {
    await empezado(db);
    await sueldo(db, gaby, 300000);
    await cambiarVisto(db, e, { coachId: gaby, cada: 'semana', desde: 'siguiente' }, EL5);
    await cambiarVisto(db, e, TODAS_A_SEMANA, EL5);
    expect(await cambiarVisto(db, e, { ...TODAS_A_SEMANA, desde: 'inicio' }, EL5)).toEqual({ desde: EMPIEZA });
    expect(await frecuencias()).toEqual([['Gaby', 'semana', '2027-01-16'], ['todas', 'semana', null]]);
    // El sueldo por quincena no se pierde: solo no cuenta por semana.
    expect(await sueldoEl(gaby, '2027-01-05')).toBe('falta');
    await cambiarVisto(db, e, { coachId: gaby, cada: 'quincena', desde: 'inicio' }, EL5);
    expect(await frecuencias()).toEqual([['todas', 'semana', null], ['Gaby', 'quincena', null]]);
    expect(await sueldoEl(gaby, '2027-01-05')).toBe(300000);
    await cambiarVisto(db, e, { coachId: gaby, cada: 'la_de_todas', desde: 'inicio' }, EL5);
    expect(await frecuencias()).toEqual([['todas', 'semana', null]]);
    expect((await bitacora()).slice(2)).toEqual([
      ['nomina.frecuencia', 'Cambió el periodo de todas a semana desde el primer periodo; antes, por quincena, y por semana desde el 16 de enero'],
      ['nomina.frecuencia', 'Puso a Gaby por quincena desde el primer periodo; antes, con el periodo de todas, y por semana desde el 16 de enero'],
      ['nomina.frecuencia', 'Regresó a Gaby al periodo de todas desde el primer periodo; antes, por quincena'],
    ]);
  });

  it('con un cierre, de quien sea, nada desde el inicio; desde el siguiente, sí', async () => {
    await empezado(db);
    await cerrarDePrueba(db, periodoEn(calendarioDe(await leerBase(db)), null, EMPIEZA)!);
    for (const coachId of [null, gaby]) await expect(cambiarVisto(db, e, { coachId, cada: 'semana', desde: 'inicio' }, EL16)).rejects.toEqual(falla('YA_HAY_CIERRES'));
    expect(await cambiarVisto(db, e, TODAS_A_SEMANA, EL16)).toEqual({ desde: '2027-02-01' });
  });
});

describe('lo que dice antes de cambiar', () => {
  it('los sueldos por escribir y las reglas de «N clases o más» que dejan de contar; lo dicho es lo que pasa', async () => {
    await empezado(db);
    const [beto, cami, dani, , fer] = [await otraCoach(db, 'Beto'), await otraCoach(db, 'Cami'), await otraCoach(db, 'Dani'), await otraCoach(db, 'Eli'), await otraCoach(db, 'Fer')];
    await sueldo(db, gaby, 300000);
    // Beto ya tiene escrito el de semana; Cami empieza a tener sueldo en febrero; Dani lo deja el 16; Eli no tiene; Fer ya salió.
    await sueldo(db, beto, 300000);
    await sueldo(db, beto, 150000, { cada: 'semana', desde: '2027-01-16' });
    await sueldo(db, cami, 200000, { desde: '2027-02-01' });
    await sueldo(db, dani, 200000);
    await sueldo(db, dani, null, { desde: '2027-01-16' });
    await sueldo(db, fer, 200000);
    await db.update(teamMember).set({ removedAt: at('2027-01-04', '10:00') }).where(eq(teamMember.id, fer));
    const q = { n: 8, por: 'quincena' } as const;
    const [paraTodas, deGaby] = [await regla(db, 'n_clases', 50000, { ...q, desde: null }), await regla(db, 'n_clases', 60000, { ...q, coachIds: [gaby] })];
    await regla(db, 'n_clases', 70000, { ...q, hasta: '2027-01-15' });
    await regla(db, 'n_clases', 20000, { n: 4, por: 'semana' });
    await regla(db, 'vinieron', 5000, { n: 4 });
    const dice = await verCambio(db, e, { coachId: null, cada: 'semana' }, EL5);
    expect(dice).toEqual({ desde: '2027-01-16', porEscribir: [{ coachId: cami, nombre: 'Cami' }, { coachId: gaby, nombre: 'Gaby' }], reglasQueNoCuentan: [paraTodas, deGaby] });
    // De una sola coach, solo lo de ella.
    expect(await verCambio(db, e, { coachId: gaby, cada: 'semana' }, EL5)).toEqual({ desde: '2027-01-16', porEscribir: [{ coachId: gaby, nombre: 'Gaby' }], reglasQueNoCuentan: [paraTodas, deGaby] });
    expect(await verCambio(db, e, { coachId: beto, cada: 'semana' }, EL5)).toEqual({ desde: '2027-01-16', porEscribir: [], reglasQueNoCuentan: [paraTodas] });
    // Apartarla con la misma frecuencia no cambia nada de lo suyo.
    expect(await verCambio(db, e, { coachId: gaby, cada: 'quincena' }, EL5)).toEqual({ desde: '2027-01-16', porEscribir: [], reglasQueNoCuentan: [] });
    // Ver no guarda.
    expect([await frecuencias(), await bitacora()]).toEqual([[['todas', 'quincena', null]], []]);
    expect(await cambiarVisto(db, e, TODAS_A_SEMANA, EL5)).toEqual({ desde: dice.desde });
    expect([await sueldoEl(gaby, '2027-01-20'), await sueldoEl(beto, '2027-01-20'), await sueldoEl(cami, '2027-02-05'), await sueldoEl(dani, '2027-01-20')]).toEqual(['falta', 150000, 'falta', 0]);
  });

  it('a quien ya va aparte, el cambio de todas no le pide nada', async () => {
    await empezado(db);
    await sueldo(db, gaby, 300000);
    await db.insert(nominaFrecuencia).values({ ...quien, coachId: gaby, cada: 'quincena' });
    const r = await regla(db, 'n_clases', 60000, { n: 8, por: 'quincena', coachIds: [gaby] });
    expect(await verCambio(db, e, { coachId: null, cada: 'semana' }, EL5)).toEqual({ desde: '2027-01-16', porEscribir: [], reglasQueNoCuentan: [] });
    expect((await verCambio(db, e, { coachId: gaby, cada: 'semana' }, EL5)).reglasQueNoCuentan).toEqual([r]);
  });

  it('a quien ya le falta el de ahora: al cambiar, también el nuevo; si se queda en la misma, no es por el cambio', async () => {
    await empezado(db);
    await sueldo(db, gaby, 150000, { cada: 'semana', desde: null });
    expect(await sueldoEl(gaby, '2027-01-05')).toBe('falta');
    await sueldo(db, gaby, 300000, { desde: '2027-02-01' });
    expect((await verCambio(db, e, { coachId: gaby, cada: 'quincena' }, EL5)).porEscribir).toEqual([]);
    const beto = await otraCoach(db, 'Beto');
    await db.insert(nominaFrecuencia).values([{ ...quien, coachId: beto, cada: 'semana' }, { ...quien, coachId: beto, cada: 'quincena', desde: '2027-01-04' }]);
    await sueldo(db, beto, 150000, { cada: 'semana', desde: null });
    expect(await sueldoEl(beto, '2027-01-05')).toBe('falta');
    // El de semana de antes no vuelve a contar solo.
    expect((await verCambio(db, e, { coachId: beto, cada: 'semana' }, EL5)).porEscribir).toEqual([{ coachId: beto, nombre: 'Beto' }]);
  });

  it('desde el inicio, lo mismo con todos los periodos', async () => {
    await empezado(db);
    await sueldo(db, gaby, 300000);
    const r = await regla(db, 'n_clases', 70000, { n: 8, por: 'quincena', desde: null, hasta: '2027-01-15' });
    expect(await verCambio(db, e, { coachId: null, cada: 'semana', desde: 'inicio' }, EL16)).toEqual({ desde: EMPIEZA, porEscribir: [{ coachId: gaby, nombre: 'Gaby' }], reglasQueNoCuentan: [r] });
    await cerrarDePrueba(db, periodoEn(calendarioDe(await leerBase(db)), null, EMPIEZA)!);
    await expect(verCambio(db, e, { coachId: null, cada: 'semana', desde: 'inicio' }, EL16)).rejects.toEqual(falla('YA_HAY_CIERRES'));
  });
});

it('dieron las 12 mientras lo veía: el cambio ya empezaría otro día, y no se guarda sin decirlo', async () => {
  await empezado(db);
  const [antes, despues] = [at('2027-01-15', '23:58'), at('2027-01-16', '00:01')];
  for (const coachId of [null, gaby]) {
    const i = { coachId, cada: 'semana', desde: 'siguiente' } as const;
    const { desde } = await verCambio(db, e, i, antes);
    expect(desde).toBe('2027-01-16');
    await expect(cambiarFrecuencia(db, e, { ...i, vioDesde: desde }, despues)).rejects.toEqual(falla('CAMBIO', { desde: '2027-02-01' }));
  }
  expect([await frecuencias(), await bitacora()]).toEqual([[['todas', 'quincena', null]], []]);
  expect(await cambiarFrecuencia(db, e, { coachId: gaby, cada: 'semana', desde: 'siguiente', vioDesde: '2027-02-01' }, despues)).toEqual({ desde: '2027-02-01' });
});

describe('quitar un cambio antes de su primer día', () => {
  let beto: string;
  beforeEach(async () => {
    await empezado(db);
    beto = await otraCoach(db, 'Beto');
    await sueldo(db, gaby, 300000);
  });
  const NADA = { sueldos: [], escritos: [], sinSueldoQueSiguen: [], aumentosQueSiguen: [] };
  /** Escrito con el cambio ya puesto: el de la frecuencia nueva. */
  const despues = (coachId: string, cents: number, x: Parameters<typeof sueldo>[3]) => sueldo(db, coachId, cents, { createdAt: at('2027-01-06', '10:00'), ...x });
  const quedan = async () => (await db.select().from(nominaSueldo).orderBy(asc(nominaSueldo.orden))).map((s) => s.id);

  it('1 y 2: se quitan los sueldos de la frecuencia nueva y vuelve a valer el de antes', async () => {
    const deBeto = await sueldo(db, beto, 280000);
    await cambiarVisto(db, e, TODAS_A_SEMANA, EL5);
    const s1 = await despues(gaby, 150000, { cada: 'semana', desde: '2027-01-16' });
    const s2 = await despues(gaby, 160000, { cada: 'semana', desde: '2027-01-25' });
    const s3 = await despues(beto, 140000, { cada: 'semana', desde: '2027-01-16' });
    const corto = await escrito(gaby, { desde: '2027-01-16', hasta: '2027-01-17', cada: 'semana' }, 40000);
    const deHoy = await escrito(gaby, { desde: '2027-01-01', hasta: '2027-01-15', cada: 'quincena' }, 310000);
    // De un inicio que ya no es: no vale para ningún periodo, con el cambio o sin él, y se queda.
    const deOtroInicio = await escrito(gaby, { desde: '2027-01-10', hasta: '2027-01-15', cada: 'quincena' }, 90000);
    expect([await sueldoEl(gaby, '2027-01-20'), await sueldoEl(gaby, '2027-01-25')]).toEqual([150000, 160000]);
    const id = await idDe(null, '2027-01-16');
    const dice = await verQuitarCambio(db, e, id, EL5);
    expect(dice).toEqual({ ...NADA, escritos: [corto], sueldos: [{ id: s3, coachId: beto, nombre: 'Beto', cents: 140000 }, { id: s1, coachId: gaby, nombre: 'Gaby', cents: 150000 }, { id: s2, coachId: gaby, nombre: 'Gaby', cents: 160000 }] });
    // El último minuto de la víspera todavía se puede. El orden de los que vio no importa.
    expect(await quitarCambio(db, e, { frecuenciaId: id, vioSueldos: [s1, s2, s3] }, at('2027-01-15', '23:59'))).toEqual(dice);
    expect(await frecuencias()).toEqual([['todas', 'quincena', null]]);
    expect((await quedan()).length).toBe(2);
    expect(await quedan()).toContain(deBeto);
    expect((await db.select().from(nominaSueldoPeriodo)).map((x) => x.id)).toEqual([deHoy, deOtroInicio]);
    expect([await sueldoEl(gaby, '2027-01-20'), await sueldoEl(beto, '2027-01-20')]).toEqual([300000, 280000]);
    expect((await bitacora()).slice(1)).toEqual([
      ['nomina.frecuencia_quitar', 'Quitó el cambio de todas a semana, que empezaba el 16 de enero'],
      ['nomina.sueldo_quitar', 'Quitó el sueldo de Beto por semana, $1,400 desde el 16 de enero, al quitar ese cambio'],
      ['nomina.sueldo_quitar', 'Quitó el sueldo de Gaby por semana, $1,500 desde el 16 de enero, al quitar ese cambio'],
      ['nomina.sueldo_quitar', 'Quitó el sueldo de Gaby por semana, $1,600 desde el 25 de enero, al quitar ese cambio'],
      ['nomina.sueldo_periodo_quitar', 'Quitó lo escrito para Gaby del 16 al 17 de enero, $400, al quitar ese cambio'],
    ]);
  });

  it('la bitácora se escribe de una vez, primero el cambio y luego cada sueldo, en orden y con quién lo quitó', async () => {
    await cambiarVisto(db, e, TODAS_A_SEMANA, EL5);
    const vioSueldos: string[] = [];
    for (let i = 0; i < 12; i++) vioSueldos.push(await despues(await otraCoach(db, `Coach ${String(i).padStart(2, '0')}`), 100000 + i * 100, { cada: 'semana', desde: '2027-01-16' }));
    const frecuenciaId = await idDe(null, '2027-01-16');
    expect(await escritasEnBitacora(db, (vista) => quitarCambio(vista, e, { frecuenciaId, vioSueldos }, EL5))).toBe(1);
    const filas = await db.select().from(auditLog).where(like(auditLog.action, 'nomina.%quitar')).orderBy(asc(auditLog.createdAt));
    expect(filas.map((f) => f.entityId)).toEqual([frecuenciaId, ...vioSueldos]);
    expect(filas.every((f) => f.actorId === e.id && f.entity === 'nomina')).toBe(true);
  });

  it('3: el cambio de todas no toca a quien sigue por su propia excepción', async () => {
    await cambiarVisto(db, e, TODAS_A_SEMANA, EL5);
    await cambiarVisto(db, e, { coachId: gaby, cada: 'semana', desde: 'siguiente' }, EL5);
    await despues(gaby, 150000, { cada: 'semana', desde: '2027-01-16' });
    const deBeto = await despues(beto, 140000, { cada: 'semana', desde: '2027-01-16' });
    // Cami se queda en quincena por la suya: su aumento no tiene que ver con lo que se quita, y no se dice.
    const cami = await otraCoach(db, 'Cami');
    await cambiarVisto(db, e, { coachId: cami, cada: 'quincena', desde: 'siguiente' }, EL5);
    await sueldo(db, cami, 200000);
    await sueldo(db, cami, 220000, { desde: '2027-01-16' });
    const r = await quitarCambio(db, e, { frecuenciaId: await idDe(null, '2027-01-16'), vioSueldos: [deBeto] }, EL5);
    expect(r).toEqual({ ...NADA, sueldos: [{ id: deBeto, coachId: beto, nombre: 'Beto', cents: 140000 }] });
    expect([await sueldoEl(gaby, '2027-01-20'), await sueldoEl(beto, '2027-01-20'), await sueldoEl(cami, '2027-01-20')]).toEqual([150000, 0, 220000]);
  });

  it('4: quitar la excepción no toca a quien sigue por el cambio de todas; quitar los dos, sí', async () => {
    await cambiarVisto(db, e, TODAS_A_SEMANA, EL5);
    await cambiarVisto(db, e, { coachId: gaby, cada: 'semana', desde: 'siguiente' }, EL5);
    const s = await despues(gaby, 150000, { cada: 'semana', desde: '2027-01-16' });
    expect(await quitarCambio(db, e, { frecuenciaId: await idDe(gaby, '2027-01-16'), vioSueldos: [] }, EL5)).toEqual(NADA);
    expect(await sueldoEl(gaby, '2027-01-20')).toBe(150000);
    expect((await quitarCambio(db, e, { frecuenciaId: await idDe(null, '2027-01-16'), vioSueldos: [s] }, EL5)).sueldos.map((x) => x.id)).toEqual([s]);
    expect(await sueldoEl(gaby, '2027-01-20')).toBe(300000);
    expect((await bitacora()).filter(([a]) => a === 'nomina.frecuencia_quitar').map(([, t]) => t)).toEqual(['Quitó que Gaby fuera por semana, que empezaba el 16 de enero', 'Quitó el cambio de todas a semana, que empezaba el 16 de enero']);
  });

  it('5: un «Sin sueldo desde…» puesto desde ese día se queda, y se dice; las reglas también se quedan', async () => {
    await cambiarVisto(db, e, TODAS_A_SEMANA, EL5);
    const r = await regla(db, 'n_clases', 20000, { n: 4, por: 'semana', desde: '2027-01-16' });
    const nuevo = await despues(gaby, 150000, { cada: 'semana', desde: '2027-01-16' });
    const sin = await sueldo(db, gaby, null, { desde: '2027-01-16' });
    const dice = await quitarCambio(db, e, { frecuenciaId: await idDe(null, '2027-01-16'), vioSueldos: [nuevo] }, EL5);
    expect(dice).toMatchObject({ sueldos: [{ id: nuevo }], sinSueldoQueSiguen: [{ coachId: gaby, nombre: 'Gaby' }], aumentosQueSiguen: [] });
    expect(await quedan()).toContain(sin);
    expect((await db.select().from(nominaRegla)).map((x) => x.id)).toEqual([r]);
    expect([await sueldoEl(gaby, '2027-01-05'), await sueldoEl(gaby, '2027-01-20')]).toEqual([300000, 0]);
  });

  it('un aumento en la frecuencia de antes sigue, también si empieza el mismo día o si lo que se quita es una excepción con esa misma frecuencia', async () => {
    await sueldo(db, gaby, 340000, { desde: '2027-01-16' });
    await sueldo(db, gaby, 350000, { desde: '2027-01-16' });
    await sueldo(db, gaby, 380000, { desde: '2027-02-01' });
    const siguen = [350000, 380000].map((cents, i) => ({ coachId: gaby, nombre: 'Gaby', cents, desde: ['2027-01-16', '2027-02-01'][i] }));
    await cambiarVisto(db, e, TODAS_A_SEMANA, EL5);
    const nuevo = await despues(gaby, 150000, { cada: 'semana', desde: '2027-01-16' });
    expect(await quitarCambio(db, e, { frecuenciaId: await idDe(null, '2027-01-16'), vioSueldos: [nuevo] }, EL5)).toEqual({ ...NADA, sueldos: [{ id: nuevo, coachId: gaby, nombre: 'Gaby', cents: 150000 }], aumentosQueSiguen: siguen });
    expect([await sueldoEl(gaby, '2027-01-20'), await sueldoEl(gaby, '2027-02-05')]).toEqual([350000, 380000]);
    await cambiarVisto(db, e, { coachId: gaby, cada: 'quincena', desde: 'siguiente' }, EL5);
    expect(await quitarCambio(db, e, { frecuenciaId: await idDe(gaby, '2027-01-16'), vioSueldos: [] }, EL5)).toEqual({ ...NADA, aumentosQueSiguen: siguen });
    expect((await quedan()).length).toBe(4);
  });

  it('la excepción que la deja en quincena mientras todas cambian: al quitarla sigue su aumento y falta el de semana', async () => {
    await sueldo(db, gaby, 350000, { desde: '2027-01-16' });
    await cambiarVisto(db, e, TODAS_A_SEMANA, EL5);
    await cambiarVisto(db, e, { coachId: gaby, cada: 'quincena', desde: 'siguiente' }, EL5);
    expect(await sueldoEl(gaby, '2027-01-20')).toBe(350000);
    expect(await quitarCambio(db, e, { frecuenciaId: await idDe(gaby, '2027-01-16'), vioSueldos: [] }, EL5)).toMatchObject({ sueldos: [], aumentosQueSiguen: [{ cents: 350000 }] });
    expect(await sueldoEl(gaby, '2027-01-20')).toBe('falta');
    expect((await quedan()).length).toBe(2);
  });

  it('el regreso de una coach a la de todas', async () => {
    await cambiarVisto(db, e, { coachId: gaby, cada: 'semana', desde: 'inicio' }, EL5);
    await sueldo(db, gaby, 150000, { cada: 'semana', desde: null });
    const dia = at('2027-01-06', '10:00');
    await cambiarVisto(db, e, { coachId: gaby, cada: 'la_de_todas', desde: 'siguiente' }, dia);
    // El de quincena de antes no cuenta: hay que escribirlo de nuevo.
    expect(await sueldoEl(gaby, '2027-01-11')).toBe('falta');
    const nuevo = await despues(gaby, 290000, { desde: '2027-01-11' });
    const r = await quitarCambio(db, e, { frecuenciaId: await idDe(gaby, '2027-01-11'), vioSueldos: [nuevo] }, dia);
    expect(r).toEqual({ ...NADA, sueldos: [{ id: nuevo, coachId: gaby, nombre: 'Gaby', cents: 290000 }] });
    expect(await sueldoEl(gaby, '2027-01-11')).toBe(150000);
    // El de quincena desde el primer periodo es de antes: no se toca.
    expect((await quedan()).length).toBe(2);
    expect((await bitacora()).find(([a]) => a === 'nomina.frecuencia_quitar')![1]).toBe('Quitó el regreso de Gaby al periodo de todas, que empezaba el 11 de enero');
  });

  it('un sueldo escrito antes de ese cambio, en la misma frecuencia, no se va: todo sigue como iba, también «Falta su sueldo»', async () => {
    // Caro, por semana, con su sueldo desde febrero; pasa a quincena, y se programa su regreso a semana.
    const caro = await otraCoach(db, 'Caro');
    await cambiarVisto(db, e, { coachId: caro, cada: 'semana', desde: 'inicio' }, EL5);
    const suyo = await sueldo(db, caro, 500000, { cada: 'semana', desde: '2027-02-01', createdAt: EL5 });
    await cambiarVisto(db, e, { coachId: caro, cada: 'quincena', desde: 'siguiente' }, at('2027-01-06', '10:00'));
    expect(await sueldoEl(caro, '2027-02-03')).toBe('falta');
    const EL20 = at('2027-01-20', '10:00');
    expect(await cambiarVisto(db, e, { coachId: caro, cada: 'semana', desde: 'siguiente' }, EL20)).toEqual({ desde: '2027-02-01' });
    expect(await sueldoEl(caro, '2027-02-03')).toBe(500000);
    const id = await idDe(caro, '2027-02-01');
    // Con uno nuevo escrito después, ese sí se va.
    const nuevo = await sueldo(db, caro, 520000, { cada: 'semana', desde: '2027-02-08', createdAt: at('2027-01-20', '11:00') });
    const dice = { ...NADA, sueldos: [{ id: nuevo, coachId: caro, nombre: 'Caro', cents: 520000 }] };
    expect(await verQuitarCambio(db, e, id, EL20)).toEqual(dice);
    expect(await quitarCambio(db, e, { frecuenciaId: id, vioSueldos: [nuevo] }, EL20)).toEqual(dice);
    expect(await quedan()).toContain(suyo);
    expect(await sueldoEl(caro, '2027-02-03')).toBe('falta');
  });

  it('con el inicio movido al día del cambio, el sueldo nuevo «desde el primer periodo» también se quita', async () => {
    await cambiarVisto(db, e, TODAS_A_SEMANA, EL5);
    await moverInicio(db, e, { inicio: '2027-01-16', vio: EMPIEZA }, EL5);
    const nuevo = await despues(gaby, 150000, { cada: 'semana', desde: null });
    expect((await quitarCambio(db, e, { frecuenciaId: await idDe(null, '2027-01-16'), vioSueldos: [nuevo] }, EL5)).sueldos.map((s) => s.id)).toEqual([nuevo]);
    expect(await sueldoEl(gaby, '2027-01-20')).toBe(300000);
  });

  it('ese día ya no se puede; ni la del primer periodo, ni una que no está; otro sueldo mientras lo veía, CAMBIO', async () => {
    await cambiarVisto(db, e, TODAS_A_SEMANA, EL5);
    const id = await idDe(null, '2027-01-16');
    const primera = (await db.select().from(nominaFrecuencia)).find((f) => f.desde === null)!.id;
    const llego = at('2027-01-16', '00:00');
    await expect(quitarCambio(db, e, { frecuenciaId: id, vioSueldos: [] }, llego)).rejects.toEqual(falla('YA_LLEGO'));
    await expect(verQuitarCambio(db, e, id, llego)).rejects.toEqual(falla('YA_LLEGO'));
    await expect(quitarCambio(db, e, { frecuenciaId: primera, vioSueldos: [] }, EL5)).rejects.toEqual(falla('YA_LLEGO'));
    for (const x of [randomUUID(), 'x']) await expect(quitarCambio(db, e, { frecuenciaId: x, vioSueldos: [] }, EL5)).rejects.toEqual(falla('NO_EXISTE'));
    const nuevo = await despues(gaby, 150000, { cada: 'semana', desde: '2027-01-16' });
    const ahora = { ...NADA, sueldos: [{ id: nuevo, coachId: gaby, nombre: 'Gaby', cents: 150000 }] };
    for (const vioSueldos of [[], [randomUUID()], [nuevo, randomUUID()]]) await expect(quitarCambio(db, e, { frecuenciaId: id, vioSueldos }, EL5)).rejects.toEqual(falla('CAMBIO', ahora));
    expect([(await frecuencias()).length, (await quedan()).length, (await bitacora()).length]).toEqual([2, 2, 1]);
    await quitarCambio(db, e, { frecuenciaId: id, vioSueldos: [nuevo] }, EL5);
    await expect(quitarCambio(db, e, { frecuenciaId: id, vioSueldos: [nuevo] }, EL5)).rejects.toEqual(falla('NO_EXISTE'));
  });
});

describe('los dos ajustes', () => {
  const totales = async (now: Date) => (await periodosAbiertos(db, e, now)).map((x) => ({ periodo: x.periodo, cents: x.cuenta.totalCents }));

  it('los dos totales de cada periodo abierto dan lo mismo que cambiarlo y leer; lo cerrado no sale ni se mueve', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    await db.insert(nominaFrecuencia).values({ ...quien, coachId: beto, cada: 'semana', desde: '2027-01-16' });
    for (const c of [gaby, beto]) await tarifa(db, c, 25000);
    await regla(db, 'vinieron', 5000, { n: 3 });
    for (const dia of ['2027-01-05', '2027-01-19', '2027-02-02']) {
      await clase(db, st, dia, '08:00');
      await clase(db, st, dia, '09:00', { vinieron: 2, faltaron: 1 });
      await clase(db, st, dia, '10:00', { coachId: beto, faltaron: 1 });
    }
    const now = at('2027-02-03', '10:00');
    await cerrarDePrueba(db, periodoEn(calendarioDe(await leerBase(db)), null, EMPIEZA)!);
    const casos: Partial<Ajustes>[] = [{ contarFaltas: true }, { pagarVacias: false }, { contarFaltas: true, pagarVacias: false }, {}];
    for (const cambio of casos) {
      const hoy = await totales(now);
      const dice = await verAjuste(db, e, cambio, now);
      expect(dice.map((x) => ({ periodo: x.periodo, cents: x.hoyCents }))).toEqual(hoy);
      expect(dice.some((x) => x.periodo.desde === EMPIEZA)).toBe(false);
      for (const [ajuste, valor] of Object.entries(cambio) as [keyof Ajustes, boolean][]) await ponerAjuste(db, e, { ajuste, valor, vio: !valor }, now);
      expect(dice.map((x) => ({ periodo: x.periodo, cents: x.quedariaCents }))).toEqual(await totales(now));
      for (const [ajuste, valor] of Object.entries(cambio) as [keyof Ajustes, boolean][]) await ponerAjuste(db, e, { ajuste, valor: !valor, vio: valor }, now);
    }
    const enero2 = (await verAjuste(db, e, { pagarVacias: false }, now)).find((x) => x.periodo.desde === '2027-01-16' && x.periodo.cada === 'quincena');
    expect(enero2).toMatchObject({ hoyCents: 50000, quedariaCents: 25000 });
    expect((await verAjuste(db, e, { contarFaltas: true }, now)).find((x) => x.periodo.desde === '2027-01-16' && x.periodo.cada === 'quincena')).toMatchObject({ hoyCents: 50000, quedariaCents: 55000 });
    expect(studioDate(now) <= (await totales(now)).at(-1)!.periodo.hasta).toBe(true);
  });

  it('sin empezar no hay periodos que comparar, y se puede cambiar', async () => {
    expect(await verAjuste(db, e, { contarFaltas: true }, EL5)).toEqual([]);
    await ponerAjuste(db, e, { ajuste: 'contarFaltas', valor: true, vio: false }, EL5);
    expect(await getReglasNomina(db)).toEqual({ inicio: null, contarFaltas: true, pagarVacias: true });
  });

  it('cada uno con su renglón; «Deshacer» lo regresa; cambiado mientras lo veía o ya así, no guarda', async () => {
    await empezado(db);
    const pon = (ajuste: keyof Ajustes, valor: boolean, vio = !valor) => ponerAjuste(db, e, { ajuste, valor, vio }, EL5);
    await pon('contarFaltas', true);
    await expect(pon('contarFaltas', true)).rejects.toEqual(falla('CAMBIO', { valor: true }));
    await expect(pon('contarFaltas', true, true)).rejects.toEqual(falla('SIN_CAMBIOS'));
    await pon('contarFaltas', false);
    await pon('pagarVacias', false);
    expect(await getReglasNomina(db)).toEqual({ inicio: EMPIEZA, contarFaltas: false, pagarVacias: false });
    await pon('pagarVacias', true);
    expect(await bitacora()).toEqual([
      'Las que faltaron ya cuentan para los bonos por alumnas', 'Las que faltaron ya no cuentan para los bonos por alumnas', 'Las clases sin alumnas ya no se pagan', 'Las clases sin alumnas ya se pagan',
    ].map((t) => ['nomina.ajuste', t]));
    const [fila] = await db.select().from(setting).where(eq(setting.key, REGLAS_NOMINA_KEY));
    expect(fila).toMatchObject({ version: 5, updatedBy: e.id, updatedAt: EL5 });
    await expect(ponerAjuste(db, e, { ajuste: 'inicio' as keyof Ajustes, valor: true, vio: false }, EL5)).rejects.toEqual(falla('DATOS'));
    await expect(ponerAjuste(db, e, { ajuste: 'pagarVacias', valor: 'no' as unknown as boolean, vio: true }, EL5)).rejects.toEqual(falla('DATOS'));
    await expect(verAjuste(db, e, { pagarVacias: 'no' as unknown as boolean }, EL5)).rejects.toEqual(falla('DATOS'));
  });
});
