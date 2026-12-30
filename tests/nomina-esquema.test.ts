import { randomUUID } from 'node:crypto';
import { sql, type SQL } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { createTestDb } from './helpers/db';
import { makeStudio, makeStudent, makeClass, type Studio } from './helpers/booking';
import { grantPackage } from '@/lib/booking/packages';

/*
 * Lo que cuida la base en el pago a coaches (spec 4c §11): cada CHECK por los dos lados, la foto de un periodo cerrado, y
 * los disparadores que anulan una decisión y anotan la salida del equipo.
 */

let db: Db; let st: Studio; let a: string; let b: string;
const code = async (p: Promise<unknown>) => { try { await p; return 'ok'; } catch (e) { let x = e as { cause?: unknown; code?: string; constraint?: string; message?: string }; while (x.cause) x = x.cause as typeof x; return x.constraint ?? x.message ?? 'x'; } };
const ex = (q: SQL) => code(db.execute(q));
beforeAll(async () => {
  db = await createTestDb({ compartida: true }); st = await makeStudio(db); a = st.coachId;
  const r = await db.execute(sql`insert into team_member (name, role, kind, sort_order) values ('Ross','I','instructora',2) returning id`); b = (r.rows[0] as { id: string }).id;
});
const Q = sql`'Ana', 'u1', now()`;
const lit = (v: unknown): SQL => v === null ? sql`null` : typeof v === 'string' && v.startsWith('=') ? sql.raw(v.slice(1)) : sql`${v}`;
const ins = (t: string, o: Record<string, unknown>) => ex(sql`insert into ${sql.raw(t)} (${sql.raw(Object.keys(o).join(','))}, por, por_id, created_at) values (${sql.join(Object.values(o).map(lit), sql`, `)}, ${Q})`);

describe('CHECK por los dos lados', () => {
  it('frecuencia', async () => {
    const f = (o: object) => ins('nomina_frecuencia', { coach_id: null, cada: 'semana', desde: null, ...o });
    expect(await f({})).toBe('ok');
    expect(await f({ cada: 'quincena' })).toBe('nomina_frecuencia_desde_key');
    expect(await f({ coach_id: a })).toBe('ok');
    expect(await f({ coach_id: a, cada: 'quincena' })).toBe('nomina_frecuencia_desde_key');
    expect(await f({ coach_id: a, cada: 'la_de_todas', desde: '2027-02-01' })).toBe('ok');
    expect(await f({ coach_id: b, cada: 'la_de_todas' })).toBe('nomina_frecuencia_cada_check');
    expect(await f({ cada: 'la_de_todas', desde: '2027-02-01' })).toBe('nomina_frecuencia_cada_check');
    expect(await f({ cada: 'mes', desde: '2027-02-01' })).toBe('nomina_frecuencia_cada_check');
    expect(await f({ cada: 'quincena', desde: '2027-02-01' })).toBe('ok');
    expect(await f({ desde: '2027-02-01' })).toBe('nomina_frecuencia_desde_key');
  });
  it('tarifa', async () => {
    const f = (o: object) => ins('nomina_tarifa', { coach_id: a, cents: 100, desde: '2027-01-05', hasta: null, ...o });
    for (const o of [{}, { cents: 0 }, { cents: 9999900 }, { cents: null }, { hasta: '2027-01-05' }]) expect(await f(o)).toBe('ok');
    expect(await f({ cents: -1 })).toBe('nomina_tarifa_cents_check');
    expect(await f({ cents: 9999901 })).toBe('nomina_tarifa_cents_check');
    expect(await f({ hasta: '2027-01-04' })).toBe('nomina_tarifa_hasta_check');
    expect(await f({ cents: null, hasta: '2027-01-06' })).toBe('nomina_tarifa_hasta_check');
  });
  it('sueldo', async () => {
    const f = (o: object) => ins('nomina_sueldo', { coach_id: a, cada: 'semana', cents: 100, desde: null, ...o });
    for (const o of [{}, { cents: 1 }, { cents: 9999900 }, { cada: 'quincena', desde: '2027-01-16' }, { cada: null, cents: null }, { cada: null, cents: null, desde: '2027-01-16' }]) expect(await f(o)).toBe('ok');
    for (const o of [{ cada: null }, { cents: null }, { cada: 'mes' }]) expect(await f(o)).toBe('nomina_sueldo_cada_check');
    for (const o of [{ cents: 0 }, { cents: 9999901 }]) expect(await f(o)).toBe('nomina_sueldo_cents_check');
    const g = (o: object) => ins('nomina_sueldo_periodo', { coach_id: a, desde: '2027-01-01', hasta: '2027-01-03', cada: 'semana', cents: 0, motivo: null, de_cents: 100, fuera: '', ...o });
    expect(await g({})).toBe('ok'); expect(await g({})).toBe('nomina_sueldo_periodo_key');
    expect(await g({ coach_id: b, motivo: 'x'.repeat(140), cents: 9999900 })).toBe('ok');
    expect(await g({ cada: 'quincena', hasta: '2027-01-01', motivo: 'x' })).toBe('ok');
    for (const o of [{ cada: 'mes' }, { hasta: '2026-12-31' }, { cents: -1 }, { cents: 9999901 }, { motivo: '' }, { motivo: 'x'.repeat(141) }]) expect(await g(o)).toBe('nomina_sueldo_periodo_check');
    // Sobre qué se escribió: siempre va, con un sueldo que se pueda tener y los días como los escribe `diasFuera`.
    const T = '2027-01-02..2027-01-03';
    for (const [i, o] of [{ de_cents: 1 }, { de_cents: 9999900 }, { fuera: T }, { fuera: `${T},${T}` }].entries()) expect(await g({ desde: `2027-02-0${i + 1}`, hasta: '2027-02-07', ...o })).toBe('ok');
    for (const o of [{ de_cents: 0 }, { de_cents: 9999901 }, { fuera: ' ' }, { fuera: '2027-01-02' }, { fuera: `${T},` }, { fuera: `${T}\n` }, { fuera: `x${T}` }]) expect(await g(o)).toBe('nomina_sueldo_periodo_base_check');
    for (const o of [{ de_cents: null }, { fuera: null }]) expect(await g(o)).not.toBe('ok');
  });
  it('regla', async () => {
    const base = { condicion: 'vinieron', n: 4, por_periodo: null, dias: "='{}'", horas: "='{}'", cents: 5000, desde: '2027-01-01', hasta: null };
    const f = (o: object) => ins('nomina_regla', { ...base, ...o });
    const sinN = { n: null };
    for (const o of [{}, { condicion: 'por_alumna', n: 1 }, { condicion: 'se_lleno', ...sinN }, { condicion: 'cubrio', ...sinN }, { condicion: 'dia_hora', ...sinN, dias: "='{5}'" }, { condicion: 'dia_hora', ...sinN, horas: "='{08:00,23:59}'" }, { condicion: 'dia_hora', ...sinN, dias: "='{0,6}'", horas: "='{00:00,09:30,19:59,20:00}'" }, { condicion: 'n_clases', por_periodo: 'semana' }, { condicion: 'n_clases', n: 1, por_periodo: 'quincena' }, { n: 1 }, { coach_ids: `='{${a},${b}}'` }, { hasta: '2027-01-01' }, { cents: 1 }, { cents: 9999900 }]) expect([o, await f(o)]).toEqual([o, 'ok']);
    const D = 'nomina_regla_datos_check';
    for (const o of [sinN, { n: 0 }, { por_periodo: 'semana' }, { dias: "='{1}'" }, { horas: "='{08:00}'" }, { condicion: 'por_alumna', ...sinN }, { condicion: 'se_lleno' }, { condicion: 'cubrio' }, { condicion: 'dia_hora', ...sinN }, { condicion: 'dia_hora', dias: "='{1}'" }, { condicion: 'n_clases' }, { condicion: 'n_clases', ...sinN, por_periodo: 'semana' }, { condicion: 'n_clases', por_periodo: 'mes' }, { condicion: 'otra' }]) expect([o, await f(o)]).toEqual([o, D]);
    // Cada condición trae solo sus datos: lo de otra se rechaza.
    const dePor = { por_periodo: 'semana' }, deDias = { dias: "='{1}'" }, deHoras = { horas: "='{08:00}'" };
    for (const c of ['por_alumna', 'se_lleno', 'cubrio']) for (const o of [dePor, deDias, deHoras]) expect([c, o, await f({ condicion: c, n: c === 'por_alumna' ? 1 : null, ...o })]).toEqual([c, o, D]);
    for (const o of [{ condicion: 'por_alumna', n: 0 }, { condicion: 'dia_hora', ...sinN, ...deDias, ...dePor }, { condicion: 'n_clases', n: 0, ...dePor }, { condicion: 'n_clases', ...dePor, ...deDias }, { condicion: 'n_clases', ...dePor, ...deHoras }]) expect([o, await f(o)]).toEqual([o, D]);
    const dh = { condicion: 'dia_hora', n: null };
    for (const d of ["='{7}'", "='{-1}'", "='{1,NULL}'", "='{NULL}'"]) expect([d, await f({ ...dh, dias: d })]).toEqual([d, 'nomina_regla_dias_check']);
    for (const k of ["='{NULL}'", `='{${a},NULL}'`]) expect([k, await f({ coach_ids: k })]).toEqual([k, 'nomina_regla_coach_ids_check']);
    const malas: string[] = [];
    for (const h of ["='{24:00}'", "='{8:00}'", "='{08:60}'", "='{NULL}'", "='{08:00,NULL}'", "='{\"\"}'", "='{08:00,\"\"}'", "='{\"08:00,09:00\"}'", "='{\"08:00,\"}'"]) if ((await f({ ...dh, horas: h })) !== 'nomina_regla_horas_check') malas.push(h);
    expect(malas).toEqual([]);
    for (const c of [0, 9999901]) expect(await f({ cents: c })).toBe('nomina_regla_cents_check');
    expect(await f({ hasta: '2026-12-31' })).toBe('nomina_regla_hasta_check');
    const nc = { condicion: 'n_clases', por_periodo: 'semana' };
    for (const o of [{ ...nc, desde: null }, { ...nc, desde: null, hasta: '2027-01-15' }, nc]) expect(await f(o)).toBe('ok');
    expect(await f({ ...nc, hasta: '2026-12-31' })).toBe('nomina_regla_hasta_check');
    for (const o of [{ desde: null }, { desde: null, hasta: '2027-01-15' }, { condicion: 'dia_hora', n: null, dias: "='{5}'", desde: null }, { condicion: 'cubrio', n: null, desde: null }, { condicion: 'se_lleno', n: null, desde: null }, { condicion: 'por_alumna', desde: null }]) expect([o, await f(o)]).toEqual([o, 'nomina_regla_hasta_check']);
  });
  it('bono', async () => {
    const id = randomUUID();
    const f = (o: object) => ins('nomina_bono', { id: randomUUID(), coach_id: a, dia: '2027-01-05', cents: 1, motivo: 'x', ...o });
    expect(await f({ id })).toBe('ok'); expect(await f({ id })).toBe('nomina_bono_pkey');
    expect(await f({ cents: 9999900, motivo: 'x'.repeat(140) })).toBe('ok');
    for (const o of [{ cents: 0 }, { cents: 9999901 }, { motivo: '' }, { motivo: 'x'.repeat(141) }]) expect(await f(o)).toBe('nomina_bono_check');
  });
});

const reng = (cents: number, clave = 'sueldo') => ({ clave, cents, datos: JSON.stringify({ tipo: 'sueldo', clave, cents, motivo: null, incompleto: false }) });
async function cierre(o: { desde?: string; hasta?: string; cada?: string; total?: number; coach?: string; coachTotal?: number; rs?: ReturnType<typeof reng>[]; junto?: string } = {}) {
  const id = randomUUID(), cc = randomUUID(); const t = o.total ?? 159000; const ct = o.coachTotal ?? t;
  await db.transaction(async (tx) => {
    await tx.execute(sql`insert into nomina_cierre (id, desde, hasta, cada, corto, total_cents, contar_faltas, pagar_vacias, reglas, junto_con, por, por_id, created_at) values (${id}, ${o.desde ?? '2027-01-01'}, ${o.hasta ?? '2027-01-15'}, ${o.cada ?? 'quincena'}, false, ${t}, false, true, '[]', ${o.junto ?? null}, ${Q})`);
    if (o.coach !== '') {
      await tx.execute(sql`insert into nomina_cierre_coach (id, cierre_id, coach_id, nombre, sueldo_cents, clases_cents, reglas_cents, bonos_cents, ajustes_cents, total_cents, clases, suplencias) values (${cc}, ${id}, ${o.coach ?? a}, 'Gaby', ${ct}, 0, 0, 0, 0, ${ct}, 0, 0)`);
      for (const [i, r] of (o.rs ?? [reng(ct)]).entries()) await tx.execute(sql`insert into nomina_cierre_renglon (cierre_coach_id, lugar, clave, cents, datos) values (${cc}, ${i}, ${r.clave}, ${r.cents}, ${r.datos}::jsonb)`);
    }
  });
  return { id, cc };
}
describe('la foto', () => {
  it('fija, cuadre diferido, dos cierres del mismo día y pago', async () => {
    db = await createTestDb(); st = await makeStudio(db); a = st.coachId;
    b = ((await db.execute(sql`insert into team_member (name, role, kind, sort_order) values ('Ross','I','instructora',2) returning id`)).rows[0] as { id: string }).id;
    const { id, cc } = await cierre();
    for (const t of ['nomina_cierre', 'nomina_cierre_coach', 'nomina_cierre_renglon']) {
      expect(await ex(sql.raw(`update ${t} set id = id`))).toMatch(/no cambia/);
      expect(await ex(sql.raw(`delete from ${t}`))).toMatch(/no cambia/);
      expect(await ex(sql.raw(`truncate ${t} cascade`))).toMatch(/no cambia/);
    }
    const mas = (r: ReturnType<typeof reng>) => ex(sql`insert into nomina_cierre_renglon (cierre_coach_id, lugar, clave, cents, datos) values (${cc}, 9, ${r.clave}, ${r.cents}, ${r.datos}::jsonb)`);
    expect(await mas(reng(100, 'z'))).toMatch(/no se le agrega nada/);
    expect(await ex(sql`insert into nomina_cierre_coach select (jsonb_populate_record(c, jsonb_build_object('id', gen_random_uuid(), 'coach_id', ${b}::text))).* from nomina_cierre_coach c where c.id = ${cc}`)).toMatch(/no se le agrega nada/);
    const enUno = (r: ReturnType<typeof reng>) => code(cierre({ coach: b, desde: '2027-02-01', hasta: '2027-02-15', rs: [r] }));
    expect(await ex(sql`insert into nomina_cierre_coach (cierre_id, coach_id, nombre, sueldo_cents, clases_cents, reglas_cents, bonos_cents, ajustes_cents, total_cents, clases, suplencias) values (${id}, ${b}, 'Ross', 0, 0, 0, 0, 0, 0, 0, 0)`)).toMatch(/no se le agrega nada/);
    // La misma transacción que cierra sí puede llevar varias coaches y varios renglones; repetidos, no.
    const deDos = (o: { otra?: string; clave?: string; partes?: number[] }) => code(db.transaction(async (tx) => {
      const c = randomUUID(); const p = o.partes ?? [700, 0, 0, 0, -200];
      await tx.execute(sql`insert into nomina_cierre (id, desde, hasta, cada, corto, total_cents, contar_faltas, pagar_vacias, reglas, por, por_id, created_at) values (${c}, '2027-06-01', '2027-06-15', 'quincena', false, 1000, false, true, '[]', ${Q})`);
      for (const k of [a, o.otra ?? b]) {
        const [x] = (await tx.execute(sql`insert into nomina_cierre_coach (cierre_id, coach_id, nombre, sueldo_cents, clases_cents, reglas_cents, bonos_cents, ajustes_cents, total_cents, clases, suplencias) values (${c}, ${k}, 'X', ${p[0]}, ${p[1]}, ${p[2]}, ${p[3]}, ${p[4]}, 500, 0, 0) returning id`)).rows as { id: string }[];
        for (const [i, s] of [reng(700), reng(-200, o.clave ?? 'correccion:1')].entries()) await tx.execute(sql`insert into nomina_cierre_renglon (cierre_coach_id, lugar, clave, cents, datos) values (${x.id}, ${i}, ${s.clave}, ${s.cents}, ${s.datos}::jsonb)`);
      }
    }));
    expect(await deDos({ otra: a })).toBe('nomina_cierre_coach_key');
    expect(await deDos({ clave: 'sueldo' })).toBe('nomina_cierre_renglon_clave_key');
    for (const p of [[701, 0, 0, 0, -200], [700, 0, 0, 0, 0], [0, 0, 0, 0, 0]]) expect([p, await deDos({ partes: p })]).toEqual([p, 'nomina_cierre_coach_total_check']);
    expect(await deDos({ partes: [0, 700, 0, 0, -200] })).toBe('ok');
    for (const o of [{ cada: 'mes' }, { desde: '2027-02-16' }, { total: -1 }]) expect([o, await code(cierre({ coach: '', desde: '2027-02-01', hasta: '2027-02-15', total: 0, ...o }))]).toEqual([o, 'nomina_cierre_check']);
    expect(await code(cierre({ coach: b, desde: '2027-02-01', hasta: '2027-02-15', total: 0, coachTotal: -1 }))).toBe('nomina_cierre_coach_total_check');
    expect(await enUno({ ...reng(100, 'z'), cents: 0 })).toBe('nomina_cierre_renglon_datos_check');
    expect(await enUno({ ...reng(0, 'z'), datos: '{}' })).toBe('nomina_cierre_renglon_datos_check');
    expect(await enUno({ ...reng(0, 'z'), clave: 'y' })).toBe('nomina_cierre_renglon_datos_check');
    expect(await mas(reng(0, 'cero'))).toMatch(/no se le agrega nada/);
    expect(await code(cierre({ coach: b, desde: '2027-02-01', hasta: '2027-02-15', rs: [reng(158999)] }))).toMatch(/no cuadra/);
    expect(await code(cierre({ coach: b, desde: '2027-02-01', hasta: '2027-02-15', total: 5, coachTotal: 4 }))).toMatch(/no cuadra/);
    expect(await code(cierre({ coach: '', desde: '2027-02-01', hasta: '2027-02-15', total: 5 }))).toMatch(/no cuadra/);
    expect(await code(cierre({ coach: '', desde: '2027-02-01', hasta: '2027-02-15', total: 0, junto: id }))).toBe('ok');
    expect(await code(cierre({ coach: b, desde: '2027-03-01', hasta: '2027-03-15', total: 5, junto: id }))).toBe('nomina_cierre_check');
    // un día compartido
    expect(await code(cierre({ desde: '2027-01-15', hasta: '2027-01-17', cada: 'semana' }))).toMatch(/ya tiene cerrado/);
    expect(await code(cierre({ desde: '2026-12-28', hasta: '2027-01-01', cada: 'semana' }))).toMatch(/ya tiene cerrado/);
    expect(await code(cierre({ desde: '2027-01-15', hasta: '2027-01-17', cada: 'semana', coach: b }))).toBe('ok');
    expect(await code(cierre({ desde: '2027-01-16', hasta: '2027-01-31' }))).toBe('ok');
    expect(await code(cierre({ coach: b }))).toBe('nomina_cierre_periodo_key');
    // pago
    const pago = (o: object) => ins('nomina_pago', { cierre_coach_id: cc, total_cents: 159000, fecha: '2027-01-16', transferencia_cents: null, efectivo_cents: null, otro_cents: null, nota: null, envio: randomUUID(), ...o });
    const S = 'nomina_pago_suma_check', F = 'nomina_pago_formas_check';
    expect(await pago({ total_cents: 158999 })).toBe('nomina_pago_total_fk');
    expect(await pago({ total_cents: null })).toMatch(/null value|not-null/);
    expect(await pago({ transferencia_cents: 100000, efectivo_cents: 58999 })).toBe(S);
    expect(await pago({ transferencia_cents: 100000, efectivo_cents: 59001 })).toBe(S);
    expect(await pago({ transferencia_cents: 158999 })).toBe(S);
    expect(await pago({ transferencia_cents: 159000, efectivo_cents: 0 })).toBe(F);
    expect(await pago({ transferencia_cents: 159001, otro_cents: -1 })).toBe(F);
    expect(await pago({ transferencia_cents: 100000, efectivo_cents: 58999, otro_cents: 1 })).toBe(F);
    expect(await pago({ nota: 'x'.repeat(141) })).toBe('nomina_pago_nota_check');
    expect(await pago({ nota: '' })).toBe('nomina_pago_nota_check');
    const cero = await cierre({ total: 0, desde: '2027-04-01', hasta: '2027-04-15' });
    expect(await pago({ cierre_coach_id: cero.cc, total_cents: 0 })).toBe('nomina_pago_total_check');
    expect(await pago({ transferencia_cents: 100000, efectivo_cents: 59000, nota: 'x'.repeat(140) })).toBe('ok');
    expect(await pago({})).toBe('nomina_pago_pkey');
    // Quitar «Pagada» borra la fila: solo con la fecha (también una de antes del periodo), cada forma y cada par.
    const T = 'transferencia_cents', E = 'efectivo_cents', O = 'otro_cents';
    for (const o of [{}, { fecha: '2026-12-20' }, { nota: 'x' }, ...[T, E, O].map((k) => ({ [k]: 159000 })), ...[[T, E], [T, O], [E, O]].map(([x, y]) => ({ [x]: 158999, [y]: 1 }))]) {
      expect(await ex(sql`delete from nomina_pago where cierre_coach_id = ${cc}`)).toBe('ok');
      expect([o, await pago(o)]).toEqual([o, 'ok']);
    }
    // Corregirla tampoco pasa sin cuadrar, ni con el total de otra.
    expect(await ex(sql`update nomina_pago set otro_cents = 2 where cierre_coach_id = ${cc}`)).toBe(S);
    expect(await ex(sql`update nomina_pago set total_cents = 159001, efectivo_cents = null, otro_cents = null where cierre_coach_id = ${cc}`)).toBe('nomina_pago_total_fk');
    expect(await pago({ cierre_coach_id: randomUUID() })).toBe('nomina_pago_total_fk');
    expect(await pago({ cierre_coach_id: null })).toMatch(/null value|not-null/);
    // corrección y diferencia
    const cor = (o: object) => ins('nomina_correccion', { id: randomUUID(), cierre_id: id, coach_id: a, dia: '2027-01-20', cents: -100, motivo: 'x', ...o });
    for (const o of [{}, { cents: 1 }, { cents: 9999900 }, { cents: -9999900, motivo: 'x'.repeat(140) }]) expect(await cor(o)).toBe('ok');
    for (const o of [{ cents: 0 }, { cents: 9999901 }, { cents: -9999901 }, { motivo: '' }, { motivo: 'x'.repeat(141) }]) expect(await cor(o)).toBe('nomina_correccion_check');
    const clase = await makeClass(db, st, '2027-01-05', '08:00');
    const dec = randomUUID();
    expect(await ins('nomina_clase', { id: dec, clase_id: clase, coach_id: a, tipo: 'pago', estado: 'vacia', pagar: false, motivo: 'x' })).toBe('ok');
    const dif = (o: object) => ins('nomina_diferencia', { lote: randomUUID(), cierre_id: id, coach_id: a, clave: 'n_clases', que: 'paso', cents: 5, dia: '2027-01-20', sin_tarifa: false, detalle: "='{}'::jsonb", decision_id: null, ...o });
    for (const o of [{}, { cents: -5 }, { que: 'asi', dia: null }, { que: 'asi', dia: null, cents: 0, sin_tarifa: true }, { que: 'no_pagada', cents: 0, decision_id: dec }]) expect([o, await dif(o)]).toEqual([o, 'ok']);
    for (const o of [{ cents: 0 }, { dia: null }, { sin_tarifa: true }, { decision_id: dec }, { que: 'asi' }, { que: 'asi', dia: null, cents: 0 }, { que: 'asi', dia: null, decision_id: dec }, { que: 'no_pagada', cents: 0 }, { que: 'no_pagada', cents: 1, decision_id: dec }, { que: 'no_pagada', cents: 0, dia: null, decision_id: dec }, { que: 'otra' }]) expect([o, await dif(o)]).toEqual([o, 'nomina_diferencia_check']);
    const lote = randomUUID();
    expect(await dif({ lote })).toBe('ok'); expect(await dif({ lote, clave: `clase:${clase}` })).toBe('ok');
    expect(await dif({ lote })).toBe('nomina_diferencia_lote_key');
  });
});
it('el principal y después los que van en blanco con junto_con, en una transacción', async () => {
  db = await createTestDb(); const k = (await makeStudio(db)).coachId;
  const corre = (alReves: boolean) => code(db.transaction(async (tx) => {
    const id = randomUUID(), cc = randomUUID(); const mes = alReves ? '05' : '03';
    const principal = async () => {
      await tx.execute(sql`insert into nomina_cierre (id, desde, hasta, cada, corto, total_cents, contar_faltas, pagar_vacias, reglas, por, por_id, created_at) values (${id}, ${`2027-${mes}-16`}, ${`2027-${mes}-31`}, 'quincena', false, 500, false, true, '[]', ${Q})`);
      await tx.execute(sql`insert into nomina_cierre_coach (id, cierre_id, coach_id, nombre, sueldo_cents, clases_cents, reglas_cents, bonos_cents, ajustes_cents, total_cents, clases, suplencias) values (${cc}, ${id}, ${k}, 'G', 500, 0, 0, 0, 0, 500, 0, 0)`);
      await tx.execute(sql`insert into nomina_cierre_renglon (cierre_coach_id, lugar, clave, cents, datos) values (${cc}, 0, 'sueldo', 500, ${reng(500).datos}::jsonb)`);
    };
    const blancos = async () => { for (const [d, h, c] of [[`2027-${mes}-01`, `2027-${mes}-15`, 'quincena'], [`2027-${mes}-01`, `2027-${mes}-07`, 'semana']]) await tx.execute(sql`insert into nomina_cierre (id, desde, hasta, cada, corto, total_cents, contar_faltas, pagar_vacias, reglas, junto_con, por, por_id, created_at) values (${randomUUID()}, ${d}, ${h}, ${c}, false, 0, false, true, '[]', ${id}, ${Q})`); };
    if (alReves) { await blancos(); await principal(); } else { await principal(); await blancos(); }
  }));
  expect(await corre(false)).toBe('ok');
  expect((await db.execute(sql`select count(*)::int as n from nomina_cierre where junto_con is not null`)).rows).toEqual([{ n: 2 }]);
  expect(await corre(true)).toMatch(/junto_con/);
});
describe('disparadores', () => {
  it('decisiones', async () => {
    db = await createTestDb(); st = await makeStudio(db); a = st.coachId;
    b = ((await db.execute(sql`insert into team_member (name, role, kind, sort_order) values ('Ross','I','instructora',2) returning id`)).rows[0] as { id: string }).id;
    const nueva = async (h: string, estado = 'vacia') => {
      const c = await makeClass(db, st, '2027-01-05', h);
      for (const o of [{ tipo: 'pago', estado, pagar: true, motivo: 'x' }, { tipo: 'suplencia', estado: null, pagar: null, motivo: null }]) expect(await ins('nomina_clase', { clase_id: c, coach_id: a, ...o })).toBe('ok');
      return c;
    };
    const vivas = async (c: string) => (await db.execute(sql`select tipo from nomina_clase where clase_id = ${c} and anulada_at is null order by tipo`)).rows.map((r) => (r as { tipo: string }).tipo);
    const c1 = await nueva('08:00');
    expect(await ins('nomina_clase', { clase_id: c1, coach_id: a, tipo: 'pago', estado: 'vacia', pagar: false, motivo: 'y' })).toBe('nomina_clase_viva_idx');
    for (const o of [{ tipo: 'pago', estado: null, pagar: true, motivo: 'x' }, { tipo: 'pago', estado: 'vacia', pagar: null, motivo: 'x' }, { tipo: 'pago', estado: 'vacia', pagar: true, motivo: null }, { tipo: 'pago', estado: 'vacia', pagar: true, motivo: '' }, { tipo: 'pago', estado: 'vacia', pagar: true, motivo: 'x'.repeat(141) }, { tipo: 'pago', estado: 'dada', pagar: true, motivo: 'x' }, { tipo: 'suplencia', estado: 'vacia', pagar: null, motivo: null }, { tipo: 'suplencia', estado: null, pagar: true, motivo: null }, { tipo: 'suplencia', estado: null, pagar: null, motivo: 'x' }, { tipo: 'zz', estado: null, pagar: null, motivo: null }]) expect([o, await ins('nomina_clase', { clase_id: c1, coach_id: b, ...o })]).toEqual([o, 'nomina_clase_check']);
    await db.execute(sql`update class_session set coach_id = coach_id, closed_at = now(), status = status where id = ${c1}`);
    expect(await vivas(c1)).toEqual(['pago', 'suplencia']);
    await db.execute(sql`update class_session set coach_id = ${b} where id = ${c1}`);
    expect(await vivas(c1)).toEqual([]);
    await db.execute(sql`update class_session set coach_id = ${a} where id = ${c1}`);
    expect(await vivas(c1)).toEqual([]);
    const c2 = await nueva('09:00', 'cancelada');
    await db.execute(sql`update class_session set status = 'cancelada' where id = ${c2}`);
    expect(await vivas(c2)).toEqual(['suplencia']);
    await db.execute(sql`update class_session set status = 'programada' where id = ${c2}`);
    expect(await vivas(c2)).toEqual(['suplencia']);
    // Decidir otra vez sí se puede, y la anulada se queda como estaba.
    expect(await ins('nomina_clase', { clase_id: c2, coach_id: a, tipo: 'pago', estado: 'vacia', pagar: false, motivo: 'x'.repeat(140) })).toBe('ok');
    expect((await db.execute(sql`select estado, anulada_at is null as viva from nomina_clase where clase_id = ${c2} and tipo = 'pago' order by estado`)).rows).toEqual([{ estado: 'cancelada', viva: false }, { estado: 'vacia', viva: true }]);
    // Cambiar otra cosa de la clase no anula nada, y lo de otra clase tampoco se toca.
    await db.execute(sql`update class_session set closed_at = now(), ajustada_at = now() where id = ${c2}`);
    expect(await vivas(c2)).toEqual(['pago', 'suplencia']);
    // listas
    const c3 = await nueva('10:00'); const c4 = await nueva('11:00', 'cancelada'); const c5 = await nueva('12:00');
    const s = await makeStudent(db); await grantPackage(db, { kind: 'sistema' }, { studentId: s, typeKey: '12' }, new Date('2027-01-02T12:00:00Z'));
    const pk = (await db.execute(sql`select id from student_package limit 1`)).rows[0] as { id: string };
    const res = (c: string, est: string) => db.execute(sql`insert into booking (student_id, class_id, reformer_id, package_id, status) values (${s}, ${c}, ${st.reformers[0].id}, ${pk.id}, ${est})`);
    await res(c3, 'falta'); expect(await vivas(c3)).toEqual(['pago', 'suplencia']);
    await db.execute(sql`update booking set status = 'tomada' where class_id = ${c3}`); expect(await vivas(c3)).toEqual(['suplencia']);
    await db.execute(sql`update booking set status = 'falta' where class_id = ${c3}`); expect(await vivas(c3)).toEqual(['suplencia']);
    await res(c4, 'tomada'); expect(await vivas(c4)).toEqual(['pago', 'suplencia']);
    await res(c5, 'tomada'); expect(await vivas(c5)).toEqual(['suplencia']);
  });
  it('lo de una clase no anula la decisión de otra: ni pasar lista, ni cambiar de coach, ni cancelarla', async () => {
    db = await createTestDb(); st = await makeStudio(db); a = st.coachId;
    b = ((await db.execute(sql`insert into team_member (name, role, kind, sort_order) values ('Ross','I','instructora',2) returning id`)).rows[0] as { id: string }).id;
    const [c1, c2, c3, otra] = await Promise.all(['08:00', '09:00', '10:00', '11:00'].map((h) => makeClass(db, st, '2027-01-05', h)));
    for (const c of [c1, otra]) expect(await ins('nomina_clase', { clase_id: c, coach_id: a, tipo: 'pago', estado: 'vacia', pagar: false, motivo: 'x' })).toBe('ok');
    expect(await ins('nomina_clase', { clase_id: otra, coach_id: a, tipo: 'suplencia' })).toBe('ok');
    const vivas = async (c: string) => (await db.execute(sql`select tipo from nomina_clase where clase_id = ${c} and anulada_at is null order by tipo`)).rows.map((r) => (r as { tipo: string }).tipo);
    const s = await makeStudent(db); await grantPackage(db, { kind: 'sistema' }, { studentId: s, typeKey: '12' }, new Date('2027-01-02T12:00:00Z'));
    await db.execute(sql`insert into booking (student_id, class_id, reformer_id, package_id, status) select ${s}, ${c1}, ${st.reformers[0].id}, id, 'tomada' from student_package limit 1`);
    expect([await vivas(c1), await vivas(otra)]).toEqual([[], ['pago', 'suplencia']]);
    await db.execute(sql`update class_session set coach_id = ${b} where id = ${c2}`);
    await db.execute(sql`update class_session set status = 'cancelada' where id = ${c3}`);
    expect(await vivas(otra)).toEqual(['pago', 'suplencia']);
  });
  it('salidas: la de cada coach va por su lado, un ciclo nuevo no cambia el de antes y el regreso nunca queda antes de la salida', async () => {
    db = await createTestDb(); a = (await makeStudio(db)).coachId;
    b = ((await db.execute(sql`insert into team_member (name, role, kind, sort_order) values ('Ross','I','instructora',2) returning id`)).rows[0] as { id: string }).id;
    const dia = (d: string) => `${d}T18:00:00.000Z`;
    const sale = (k: string, d: string) => db.execute(sql`update team_member set removed_at = ${dia(d)}, updated_at = ${dia(d)} where id = ${k}`);
    const vuelve = (k: string, d: string) => db.execute(sql`update team_member set removed_at = null, updated_at = ${dia(d)} where id = ${k}`);
    const de = async (k: string) => ((await db.execute(sql`select salio_at, volvio_at from nomina_salida where coach_id = ${k} order by salio_at`)).rows as { salio_at: string; volvio_at: string | null }[])
      .map((r) => [r.salio_at, r.volvio_at].map((x) => x && new Date(x).toISOString()));
    await sale(a, '2027-01-05'); await sale(b, '2027-01-06');
    await vuelve(a, '2027-01-08');
    expect(await de(a)).toEqual([[dia('2027-01-05'), dia('2027-01-08')]]);
    expect(await de(b)).toEqual([[dia('2027-01-06'), null]]);
    await sale(a, '2027-02-05'); await vuelve(a, '2027-02-09');
    expect(await de(a)).toEqual([[dia('2027-01-05'), dia('2027-01-08')], [dia('2027-02-05'), dia('2027-02-09')]]);
    // Con la hora del regreso atrasada, cuenta la de la salida: no hubo ningún día fuera.
    await vuelve(b, '2027-01-03');
    expect(await de(b)).toEqual([[dia('2027-01-06'), dia('2027-01-06')]]);
  });
  it('salida', async () => {
    const q = async () => (await db.execute(sql`select salio_at, volvio_at from nomina_salida order by salio_at`)).rows as { salio_at: string; volvio_at: string | null }[];
    db = await createTestDb(); a = (await makeStudio(db)).coachId;
    await db.execute(sql`update team_member set removed_at = '2027-01-05T18:00:00Z', updated_at = '2027-01-05T18:00:00Z' where id = ${a}`);
    expect(await q()).toHaveLength(1); expect((await q())[0].volvio_at).toBeNull();
    await db.execute(sql`update team_member set removed_at = null, updated_at = '2027-01-08T18:00:00Z' where id = ${a}`);
    // Cambiar otra cosa de su ficha no agrega otra salida.
    const n = (await q()).length;
    await db.execute(sql`update team_member set name = 'Gaby R.', removed_at = null where id = ${a}`);
    expect(await q()).toHaveLength(n);
    const r = await q(); expect(new Date(r[0].salio_at).toISOString()).toBe('2027-01-05T18:00:00.000Z'); expect(new Date(r[0].volvio_at!).toISOString()).toBe('2027-01-08T18:00:00.000Z');
    await db.execute(sql`update team_member set removed_at = '2027-02-05T18:00:00Z' where id = ${a}`);
    await db.execute(sql`update team_member set removed_at = null where id = ${a}`);
    const z = await q(); expect(z).toHaveLength(2); expect(z.every((x) => x.volvio_at !== null)).toBe(true);
  });
});
