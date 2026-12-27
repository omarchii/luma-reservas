import { existsSync } from 'node:fs';
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ACUITY_MOTIVOS } from '@/db/schema/acuity';
import { leerCsv } from '@/lib/acuity/csv';
import { nombreCanonico } from '@/lib/acuity/cuentas';
import { ErrorAcuity } from '@/lib/acuity/errores';
import type { DatosAcuity, PaqueteAcuity, ReservaAcuity } from '@/lib/acuity/formato';
import type { FotoBase } from '@/lib/acuity/foto';
import { escribirInforme, leerPlan, QUE_HACER } from '@/lib/acuity/informe';
import { armarPlan, type Plan, type ReservaPlan } from '@/lib/acuity/plan';
import { RAIZ_DEL_REPO } from '@/lib/acuity/rutas';
import { studioInstant } from '@/lib/booking/time';
import { CORTE, EXPORTADO_EL, carpetaTemporal, claseDePrueba, clasesDePrueba, datosDePrueba, fotoDePrueba } from './helpers/acuity';

const DIA = '2027-01-04'; // lunes
const DIA2 = '2027-01-05';
const GRUPO = 'Reformer grupal';
/** La hora del seco: la noche del 29, en Cancún. */
const AHORA_SECO = studioInstant('2026-12-29', '22:30');

const base = datosDePrueba();
const paquete = (c: Partial<PaqueteAcuity>): PaqueteAcuity => ({ ...base.paquetes[0], ...c });
const reserva = (c: Partial<ReservaAcuity>): ReservaAcuity => ({ ...base.reservas[0], ...c });
const ana = { correo: 'ana@ejemplo.mx', nombre: 'Ana', apellido: 'Nueva', telefono: '998 123 4567' };
const bea = { correo: 'bea@ejemplo.mx', nombre: 'Bea', apellido: 'Existente', telefono: '998 222 3333' };
const cris = { correo: 'cris@ejemplo.mx', nombre: 'Cris', apellido: 'Par', telefono: '998 444 5555' };

/**
 * Tres alumnas: Ana (nueva), Bea (ya está en LÜMA) y Cris (nueva, con un posible par en LÜMA por el nombre: pendiente).
 * Tres paquetes de 8 clases: P-1 (R 3, N 3 → 6), P-2 (R 2, N 2 → 4) y P-3 (R 2, N 2 → 4): 14 clases. Siete reservas:
 * cinco entran; A-3 no tiene clase (10:00) y C-2 está llena.
 */
function escenario(): { d: DatosAcuity; f: FotoBase } {
  let fila = 2;
  const d = datosDePrueba({
    clientas: [ana, bea, cris].map((c) => ({ ...c, fila: fila++ })),
    paquetes: [
      paquete({ codigo: 'P-1', correo: ana.correo, nombreDeQuien: 'Ana Nueva', restantes: 3, fila: 2 }),
      paquete({ codigo: 'P-2', correo: bea.correo, nombreDeQuien: 'Bea Existente', restantes: 2, fila: 3 }),
      paquete({ codigo: 'P-3', correo: cris.correo, nombreDeQuien: 'Cris Par', restantes: 2, fila: 4 }),
    ],
    reservas: [
      reserva({ idAcuity: 'A-1', ...ana, codigo: 'P-1', fecha: DIA, hora: '08:00', reservadaEl: '2026-12-20T08:00:00-05:00' }),
      reserva({ idAcuity: 'A-2', ...ana, codigo: 'P-1', fecha: DIA, hora: '09:00', reservadaEl: '2026-12-20T08:01:00-05:00' }),
      reserva({ idAcuity: 'A-3', ...ana, codigo: 'P-1', fecha: DIA, hora: '10:00', reservadaEl: '2026-12-20T08:02:00-05:00' }),
      reserva({ idAcuity: 'B-1', ...bea, codigo: 'P-2', fecha: DIA, hora: '08:00', reservadaEl: '2026-12-20T08:03:00-05:00' }),
      reserva({ idAcuity: 'B-2', ...bea, codigo: 'P-2', fecha: DIA2, hora: '08:00', reservadaEl: '2026-12-20T08:04:00-05:00' }),
      reserva({ idAcuity: 'C-1', ...cris, codigo: 'P-3', fecha: DIA, hora: '09:00', reservadaEl: '2026-12-20T08:05:00-05:00' }),
      reserva({ idAcuity: 'C-2', ...cris, codigo: 'P-3', fecha: DIA2, hora: '09:00', reservadaEl: '2026-12-20T08:06:00-05:00' }),
    ].map((r) => ({ ...r, tipo: GRUPO, fila: fila++ })),
  });
  const f = fotoDePrueba({
    clases: clasesDePrueba(
      claseDePrueba(DIA, '08:00'),
      claseDePrueba(DIA, '09:00'),
      claseDePrueba(DIA2, '08:00'),
      claseDePrueba(DIA2, '09:00', { libres: 0 }),
    ),
    existentes: new Map([[bea.correo, { id: 's-bea', active: true }]]),
    parecidas: [
      { id: 's-bea', email: bea.correo, phone: '+52 998 222 3333', nombreCanonico: nombreCanonico(bea.nombre, bea.apellido), gmail: '', active: true },
      { id: 's-cristina', email: 'cristina@ejemplo.mx', phone: null, nombreCanonico: nombreCanonico(cris.nombre, cris.apellido), gmail: '', active: true },
    ],
  });
  return { d, f };
}

const armar = (d: DatosAcuity, f: FotoBase) => armarPlan(d, f, { corte: CORTE, exportHora: EXPORTADO_EL, descuentaAlReservar: true });

let carpetas: string[] = [];
async function nuevaCarpeta(): Promise<string> {
  const c = await carpetaTemporal();
  carpetas.push(c);
  return c;
}
afterEach(async () => {
  await Promise.all(carpetas.map((c) => rm(c, { recursive: true, force: true })));
  carpetas = [];
});

async function csv(dir: string, archivo: string) {
  const { encabezado, filas } = leerCsv(await readFile(path.join(dir, archivo), 'utf8'));
  return { encabezado, filas: filas.map((x) => x.valores) };
}

async function informeDe(plan: Plan, d: DatosAcuity) {
  const dir = await escribirInforme(await nuevaCarpeta(), plan, { datos: d, ahora: AHORA_SECO });
  return dir;
}

describe('escribirInforme: los archivos', () => {
  it('el escenario da lo que el resumen promete', () => {
    const { d, f } = escenario();
    const plan = armar(d, f);
    expect(plan.conteos).toMatchObject({
      alumnas_nuevas: 2, alumnas_existentes: 1, paquetes: 3, clases_que_se_dan: 14,
      reservas_entran: 5, reservas_no_entran: 2, sin_clase: 1, llena: 1,
    });
    expect(plan.pendientes.map((p) => `${p.tipo} ${p.clave}`)).toEqual(['par cris@ejemplo.mx|cristina@ejemplo.mx']);
  });

  it('1 · escribe los nueve archivos en informe-<AAAAMMDD-HHmm>, fuera del repo', async () => {
    const { d, f } = escenario();
    const carpeta = await nuevaCarpeta();
    const dir = await escribirInforme(carpeta, armar(d, f), { datos: d, ahora: AHORA_SECO });
    expect(dir).toBe(path.join(carpeta, 'informe-20261229-2230'));
    expect((await readdir(dir)).sort()).toEqual([
      'alumnas.csv', 'paquetes-fuera.csv', 'paquetes.csv', 'pendientes.csv', 'plan.json', 'reservas-entran.csv',
      'reservas-no-entran.csv', 'reservas-otras.csv', 'resumen.md',
    ]);
  });

  it('1b · dos secos en el mismo minuto no se pisan', async () => {
    const { d, f } = escenario();
    const carpeta = await nuevaCarpeta();
    const uno = await escribirInforme(carpeta, armar(d, f), { datos: d, ahora: AHORA_SECO });
    const dos = await escribirInforme(carpeta, armar(d, f), { datos: d, ahora: AHORA_SECO });
    expect(dos).not.toBe(uno);
    expect(path.basename(dos)).toBe('informe-20261229-2230-2');
  });

  it('2 · plan.json trae el hash, se vuelve a leer igual, y armarPlan da el mismo hash', async () => {
    const { d, f } = escenario();
    const plan = armar(d, f);
    const dir = await informeDe(plan, d);
    const json = JSON.parse(await readFile(path.join(dir, 'plan.json'), 'utf8')) as Plan;
    expect(json.hash).toBe(plan.hash);
    const leido = await leerPlan(dir);
    expect(leido).toEqual(plan);
    expect(armar(d, f).hash).toBe(leido.hash);
  });

  it('2b · un plan.json cambiado a mano no se acepta', async () => {
    const { d, f } = escenario();
    const dir = await informeDe(armar(d, f), d);
    const archivo = path.join(dir, 'plan.json');
    const json = JSON.parse(await readFile(archivo, 'utf8')) as Plan;
    json.paquetes[0].clases = 99;
    await writeFile(archivo, JSON.stringify(json), 'utf8');
    await expect(leerPlan(dir)).rejects.toThrow(ErrorAcuity);
    await expect(leerPlan(dir)).rejects.toThrow(/plan\.json/);
    await writeFile(archivo, JSON.stringify({ hash: json.hash, alumnas: 3 }), 'utf8');
    await expect(leerPlan(dir)).rejects.toThrow(ErrorAcuity);
  });

  it('3 · resumen.md empieza con el texto exacto', async () => {
    const { d, f } = escenario();
    const plan = armar(d, f);
    const resumen = await readFile(path.join(await informeDe(plan, d), 'resumen.md'), 'utf8');
    expect(resumen.startsWith(
      [
        '# Seco de Acuity: corte del 30 de diciembre',
        '',
        '**No se escribió nada.** Este es el plan de lo que se haría.',
        '',
        '- Alumnas: 3 (2 nuevas, 1 ya estaba en LÜMA)',
        '- Paquetes: 3, con 14 clases en total',
        '- Reservas desde el corte: 5 entran, 2 no entran',
        '- **Pendientes: 1.** La corrida real no arranca hasta resolverlos (ver pendientes.csv).',
        '',
        `Código del plan: \`${plan.hash}\``,
        '',
      ].join('\n'),
    )).toBe(true);
    // La hora del export, con el formato de la app.
    expect(resumen).toContain('Export de Acuity: 29 de diciembre a las 10:00 PM');
    expect(resumen).toContain('cris@ejemplo.mx y cristina@ejemplo.mx');
    expect(resumen).not.toContain('ya pasó');
  });

  it('3b · sin pendientes lo dice, y una clase que ya pasó va arriba del resumen', async () => {
    const d = datosDePrueba({
      reservas: [reserva({ idAcuity: 'A-1', fecha: CORTE, hora: '08:00' }), reserva({ idAcuity: 'A-2', hora: '08:00' })],
    });
    const f = fotoDePrueba({ ahora: studioInstant(CORTE, '09:00').toISOString(), clases: clasesDePrueba(claseDePrueba(CORTE, '08:00'), claseDePrueba(DIA, '08:00')) });
    const plan = armar(d, f);
    expect(plan.conteos.ya_paso).toBe(1);
    const resumen = await readFile(path.join(await informeDe(plan, d), 'resumen.md'), 'utf8');
    const [titulo, vacio, aviso] = resumen.split('\n');
    expect(titulo).toBe('# Seco de Acuity: corte del 30 de diciembre');
    expect(vacio).toBe('');
    expect(aviso).toBe('> **Ojo: 1 clase desde el corte ya pasó.** No vuelve a ningún saldo: recepción verifica si vino (ver reservas-no-entran.csv).');
    expect(resumen).toContain('- Alumnas: 1 (1 nueva, 0 ya estaban en LÜMA)');
    expect(resumen).toContain('- Paquetes: 1, con 6 clases en total');
    expect(resumen).toContain('- Reservas desde el corte: 1 entra, 1 no entra');
    expect(resumen).toContain('- Pendientes: ninguno.');
  });

  it('4 · reservas-no-entran.csv: sus columnas y qué hacer con cada motivo', async () => {
    const { d, f } = escenario();
    const plan = armar(d, f);
    const molde = plan.reservas.find((r) => r.idAcuity === 'C-2')!;
    const reservas: ReservaPlan[] = ACUITY_MOTIVOS.map((motivo, i) => ({
      ...molde, idAcuity: `M-${i}`, fecha: `2027-01-1${i}`, entra: false, motivo, cercanas: [], avisos: [],
      // codigo_ajeno: la reserva de Ana con el paquete de Cris.
      ...(motivo === 'codigo_ajeno' ? { correo: ana.correo, codigo: 'P-3' } : {}),
      ...(motivo === 'codigo_no_traido' ? { codigo: null, avisos: ['El paquete P-9 no se trajo: Es un regalo por monto: se cobra en caja'] } : {}),
      ...(motivo === 'sin_pago' || motivo === 'cuenta_no_traida' ? { codigo: null } : {}),
    }));
    const dir = await informeDe({ ...plan, reservas }, d);
    const { encabezado, filas } = await csv(dir, 'reservas-no-entran.csv');
    expect(encabezado).toEqual(['correo', 'nombre', 'telefono', 'dia', 'hora_acuity', 'motivo', 'que_hacer', 'cercana_1', 'cercana_2', 'id_acuity']);
    // Cada motivo va en su día (10 a 18 de enero): la fila se encuentra por su día.
    const queHacer = Object.fromEntries(ACUITY_MOTIVOS.map((m, i) => [m, filas.find((x) => x.dia.includes(` 1${i} ene`))?.que_hacer]));
    expect(queHacer).toEqual({
      sin_clase: 'Ofrecerle otra clase; la clase quedó en su saldo',
      llena: 'Ofrecerle otra clase; la clase quedó en su saldo',
      sin_pago: 'Venderle su clase en el estudio y reservarle desde el panel',
      codigo_ajeno: 'Usaba el paquete de cris@ejemplo.mx: venderle o reservarle con su propio paquete; la clase volvió al paquete de la dueña',
      regla_del_paquete: 'Su paquete no le alcanza ese día; revisar con ella',
      ya_tiene_lugar: 'Ya tenía esa clase en LÜMA: nada que hacer',
      ya_paso: 'La clase ya pasó: verificar si vino',
      codigo_no_traido: 'Su reserva usaba un paquete que no se trajo (P-9: Es un regalo por monto: se cobra en caja): revisar con ella',
      cuenta_no_traida: 'Su cuenta no se trajo: atenderla a mano',
    });
    expect(Object.keys(QUE_HACER).sort()).toEqual([...ACUITY_MOTIVOS].sort());

    // El aviso del mapa de horas va antes que el del paquete: el motivo sale del aviso del paquete y el otro va detrás.
    const conHora: ReservaPlan = {
      ...reservas[ACUITY_MOTIVOS.indexOf('codigo_no_traido')],
      avisos: ['Se pasó de las 7:00 AM a las 8:00 AM por el mapa de horas', 'El paquete P-9 no se trajo: Es un regalo por monto: se cobra en caja'],
    };
    const fila = (await csv(await informeDe({ ...plan, reservas: [conHora] }, d), 'reservas-no-entran.csv')).filas[0];
    expect(fila.que_hacer).toBe(
      'Su reserva usaba un paquete que no se trajo (P-9: Es un regalo por monto: se cobra en caja): revisar con ella · Se pasó de las 7:00 AM a las 8:00 AM por el mapa de horas',
    );
  });

  it('4b · reservas-no-entran.csv: sus datos, la hora como en la app y las cercanas', async () => {
    const { d, f } = escenario();
    const dir = await informeDe(armar(d, f), d);
    const { filas } = await csv(dir, 'reservas-no-entran.csv');
    expect(filas).toEqual([
      {
        correo: ana.correo, nombre: 'Ana Nueva', telefono: "'+52 998 123 4567", dia: 'Lun 4 ene 2027', hora_acuity: '10:00 AM',
        motivo: 'No hay clase a esa hora en LÜMA', que_hacer: 'Ofrecerle otra clase; la clase quedó en su saldo', cercana_1: '', cercana_2: '', id_acuity: 'A-3',
      },
      {
        correo: cris.correo, nombre: 'Cris Par', telefono: "'+52 998 444 5555", dia: 'Mar 5 ene 2027', hora_acuity: '9:00 AM',
        motivo: 'La clase está llena', que_hacer: 'Ofrecerle otra clase; la clase quedó en su saldo', cercana_1: '8:00 AM', cercana_2: '', id_acuity: 'C-2',
      },
    ]);
  });

  it('4c · una reserva sin cuenta (sin pago) se nombra con los datos de Acuity, y sus otros avisos van en qué hacer', async () => {
    const d = datosDePrueba({
      clientas: [],
      paquetes: [],
      reservas: [reserva({ idAcuity: 'S-1', correo: 'Sol@Ejemplo.mx', nombre: 'Sol', apellido: 'Sinpago', telefono: '998 999 0000', codigo: '' })],
    });
    const plan = armar(d, fotoDePrueba());
    expect(plan.reservas[0].motivo).toBe('sin_pago');
    const conAviso = { ...plan, reservas: [{ ...plan.reservas[0], avisos: ['Se pasó de las 7:00 AM a las 8:00 AM por el mapa de horas'] }] };
    const { filas } = await csv(await informeDe(conAviso, d), 'reservas-no-entran.csv');
    expect(filas[0]).toMatchObject({
      correo: 'sol@ejemplo.mx', nombre: 'Sol Sinpago', telefono: '998 999 0000', id_acuity: 'S-1',
      que_hacer: 'Venderle su clase en el estudio y reservarle desde el panel · Se pasó de las 7:00 AM a las 8:00 AM por el mapa de horas',
    });
  });

  it('5 · con la carpeta dentro del repo lanza el error de rutas.ts y no escribe nada', async () => {
    const { d, f } = escenario();
    const dentro = path.join(RAIZ_DEL_REPO, 'tmp-acuity-informe');
    await expect(escribirInforme(dentro, armar(d, f), { datos: d, ahora: AHORA_SECO })).rejects.toThrow(/no van dentro del repo/);
    expect(existsSync(dentro)).toBe(false);
  });

  it('6 · reservas-entran.csv', async () => {
    const { d, f } = escenario();
    const { encabezado, filas } = await csv(await informeDe(armar(d, f), d), 'reservas-entran.csv');
    expect(encabezado).toEqual(['correo', 'nombre', 'telefono', 'dia', 'hora_acuity', 'hora_luma', 'paquete', 'avisos', 'id_acuity']);
    expect(filas.map((x) => `${x.correo} ${x.dia} ${x.hora_luma} ${x.paquete}`)).toEqual([
      'ana@ejemplo.mx Lun 4 ene 2027 8:00 AM P-1',
      'ana@ejemplo.mx Lun 4 ene 2027 9:00 AM P-1',
      'bea@ejemplo.mx Lun 4 ene 2027 8:00 AM P-2',
      'bea@ejemplo.mx Mar 5 ene 2027 8:00 AM P-2',
      'cris@ejemplo.mx Lun 4 ene 2027 9:00 AM P-3',
    ]);
  });

  it('7 · alumnas.csv', async () => {
    const { d, f } = escenario();
    const { encabezado, filas } = await csv(await informeDe(armar(d, f), d), 'alumnas.csv');
    expect(encabezado).toEqual(['correo', 'nombre', 'apellido', 'telefono', 'cuenta', 'paquetes', 'reservas_entran', 'reservas_no_entran', 'avisos']);
    expect(filas.map((x) => [x.correo, x.cuenta, x.paquetes, x.reservas_entran, x.reservas_no_entran])).toEqual([
      ['ana@ejemplo.mx', 'Nueva', 'P-1', '2', '1'],
      ['bea@ejemplo.mx', 'Ya estaba en LÜMA (se queda su nombre y celular de LÜMA)', 'P-2', '2', '0'],
      ['cris@ejemplo.mx', 'Nueva', 'P-3', '1', '1'],
    ]);
  });

  it('8 · paquetes.csv con sus avisos y el vencimiento de Acuity (el vencido antes del corte)', async () => {
    const d = datosDePrueba({
      paquetes: [paquete({ codigo: 'P-1', restantes: 4, venceEl: '2026-12-20' })],
      reservas: [reserva({ idAcuity: 'A-1', codigo: 'P-1', fecha: DIA, hora: '08:00' })],
    });
    const plan = armar(d, fotoDePrueba());
    const { encabezado, filas } = await csv(await informeDe(plan, d), 'paquetes.csv');
    expect(encabezado).toEqual([
      'correo', 'nombre', 'codigo', 'producto_en_acuity', 'paquete_en_luma', 'le_quedaban', 'reservas_desde_el_corte',
      'ya_pasaron', 'clases_que_se_le_dan', 'empieza', 'vence', 'vence_en_acuity', 'avisos',
    ]);
    const p = plan.paquetes[0];
    expect(filas[0]).toMatchObject({
      correo: 'ana@ejemplo.mx', nombre: 'Ana Prueba', codigo: 'P-1', producto_en_acuity: '8 clases', paquete_en_luma: p.nombre,
      le_quedaban: '0', reservas_desde_el_corte: '1', ya_pasaron: '0', clases_que_se_le_dan: String(p.clases),
      vence_en_acuity: '20 dic 2026',
    });
    expect(filas[0].avisos).toContain('Venció el 20 de diciembre en Acuity; se trae solo para su reserva desde el corte');
    expect(filas[0].avisos).toBe(p.avisos.join(' · '));
  });

  it('8b · paquetes.csv: el Ilimitado y el que no trae vencimiento', async () => {
    const d = datosDePrueba({
      paquetes: [paquete({ codigo: 'P-1', producto: 'Ilimitado', restantes: 'ilimitado', venceEl: null })],
      mapa: [{ producto: 'Ilimitado', tipoLuma: 'ilimitado', nombreEnLuma: '', motivo: '' }],
    });
    const { filas } = await csv(await informeDe(armar(d, fotoDePrueba()), d), 'paquetes.csv');
    expect(filas[0]).toMatchObject({ le_quedaban: 'Ilimitado', clases_que_se_le_dan: 'Ilimitado', vence_en_acuity: 'Sin fecha' });
  });

  it('8c · paquetes.csv: el paquete con pendiente codigo lo avisa primero', async () => {
    const d = datosDePrueba({
      clientas: [...base.clientas, { ...bea, fila: 3 }],
      reservas: [base.reservas[0], reserva({ idAcuity: 'B-1', ...bea, codigo: 'P-1', hora: '09:00' })],
    });
    const plan = armar(d, fotoDePrueba());
    expect(plan.pendientes.map((p) => `${p.tipo} ${p.clave}`)).toEqual(['codigo P-1']);
    const { filas } = await csv(await informeDe(plan, d), 'paquetes.csv');
    expect(filas.map((x) => x.codigo)).toEqual(['P-1']);
    expect(filas[0].avisos).toBe(['Falta decidir de quién es (ver pendientes.csv)', ...plan.paquetes[0].avisos].join(' · '));
    // Sin el pendiente, no.
    const sinPendiente = { ...d, decisiones: [...d.decisiones, { caso: 'codigo' as const, clave: 'P-1', decision: 'de_quien_compro' as const, correo: null }] };
    const otra = await csv(await informeDe(armar(sinPendiente, fotoDePrueba()), sinPendiente), 'paquetes.csv');
    expect(otra.filas[0].avisos).not.toContain('Falta decidir');
  });

  it('9 · paquetes-fuera.csv', async () => {
    const d = datosDePrueba({
      paquetes: [base.paquetes[0], paquete({ codigo: 'R-1', producto: 'Regalo $500', restantes: 1, nombreDeQuien: 'Ana Prueba' })],
      mapa: [...base.mapa, { producto: 'Regalo $500', tipoLuma: 'no_se_trae', nombreEnLuma: '', motivo: 'Es un regalo por monto: se cobra en caja' }],
    });
    const { encabezado, filas } = await csv(await informeDe(armar(d, fotoDePrueba()), d), 'paquetes-fuera.csv');
    expect(encabezado).toEqual(['correo', 'nombre', 'codigo', 'producto_en_acuity', 'le_quedaban', 'por_que_no_se_trae']);
    expect(filas).toEqual([
      { correo: 'ana@ejemplo.mx', nombre: 'Ana Prueba', codigo: 'R-1', producto_en_acuity: 'Regalo $500', le_quedaban: '1', por_que_no_se_trae: 'Es un regalo por monto: se cobra en caja' },
    ]);
  });

  it('9b · paquetes + paquetes-fuera = todos los códigos de la hoja, cada uno con su porqué', async () => {
    const d = datosDePrueba({
      paquetes: [
        base.paquetes[0],
        paquete({ codigo: 'V-1', venceEl: '2026-12-15' }), // vencido sin reservas
        paquete({ codigo: 'Z-1', restantes: 0 }), // sin clases y sin reservas
        paquete({ codigo: 'S-1', correo: '', nombreDeQuien: 'Sin Correo' }), // sin correo: pendiente
        paquete({ codigo: 'X-1', producto: 'Paquete raro' }), // producto sin mapa: pendiente
      ],
      reservas: [base.reservas[0]],
    });
    const plan = armar(d, fotoDePrueba());
    const dir = await informeDe(plan, d);
    const paquetes = (await csv(dir, 'paquetes.csv')).filas.map((x) => x.codigo);
    const fuera = (await csv(dir, 'paquetes-fuera.csv')).filas;
    expect([...paquetes, ...fuera.map((x) => x.codigo)].sort()).toEqual(d.paquetes.map((p) => p.codigo).sort());
    const porque = Object.fromEntries(fuera.map((x) => [x.codigo, x.por_que_no_se_trae]));
    expect(porque).toEqual({
      'V-1': 'Venció el 15 de diciembre en Acuity y no tiene reservas desde el corte',
      'Z-1': 'No le quedaban clases y no tiene reservas desde el corte',
      'S-1': 'No tiene correo en Acuity: falta decidirlo (ver pendientes.csv)',
      'X-1': 'Su producto «Paquete raro» no está en mapa-paquetes.csv (ver pendientes.csv)',
    });
  });

  it('10 · pendientes.csv', async () => {
    const { d, f } = escenario();
    const plan = armar(d, f);
    const { encabezado, filas } = await csv(await informeDe(plan, d), 'pendientes.csv');
    expect(encabezado).toEqual(['tipo', 'quien_o_que', 'que_hacer']);
    expect(filas).toEqual([
      { tipo: 'Posible misma persona', quien_o_que: 'cris@ejemplo.mx y cristina@ejemplo.mx', que_hacer: plan.pendientes[0].detalle },
    ]);
  });

  it('11 · reservas-otras.csv sale de las citas que no son de grupo', async () => {
    const d = datosDePrueba({
      reservas: [base.reservas[0], reserva({ idAcuity: 'P-9', tipo: 'Privada', fecha: DIA, hora: '12:00', coach: 'Coach Dos', codigo: '', pagada: true })],
    });
    const plan = armar(d, fotoDePrueba());
    expect(plan.otras).toHaveLength(1);
    const { encabezado, filas } = await csv(await informeDe(plan, d), 'reservas-otras.csv');
    expect(encabezado).toEqual(['correo', 'nombre', 'telefono', 'dia', 'hora', 'tipo_de_cita', 'coach', 'codigo', 'pagada', 'que_hacer', 'id_acuity']);
    expect(filas).toEqual([
      {
        correo: 'ana@ejemplo.mx', nombre: 'Ana Prueba', telefono: '998 123 4567', dia: 'Lun 4 ene 2027', hora: '12:00 PM',
        tipo_de_cita: 'Privada', coach: 'Coach Dos', codigo: '', pagada: 'Sí', que_hacer: 'No es clase de grupo: no se trae, atenderla a mano', id_acuity: 'P-9',
      },
    ]);
  });

  it('12 · las cuentas con no_traer salen en el resumen', async () => {
    const d = datosDePrueba({ decisiones: [...base.decisiones, { caso: 'cuenta_existente', correo: 'ana@ejemplo.mx', decision: 'no_traer' }] });
    const plan = armar(d, fotoDePrueba({ existentes: new Map([['ana@ejemplo.mx', { id: 's-ana', active: false }]]) }));
    expect(plan.noTraidas.map((n) => n.correo)).toEqual(['ana@ejemplo.mx']);
    const dir = await informeDe(plan, d);
    const resumen = await readFile(path.join(dir, 'resumen.md'), 'utf8');
    expect(resumen).toContain('- ana@ejemplo.mx: no se trae nada suyo');
    const { filas } = await csv(dir, 'reservas-no-entran.csv');
    expect(filas[0].que_hacer).toBe('Su cuenta no se trajo: atenderla a mano');
  });

  it('13 · los CSV llevan BOM para Excel (plan.json no) y neutralizan lo que Excel tomaría por fórmula', async () => {
    const d = datosDePrueba({
      clientas: [{ ...base.clientas[0], nombre: '=HYPERLINK("x")', apellido: '@Prueba' }],
      reservas: [reserva({ idAcuity: 'A-1', nombre: '=HYPERLINK("x")', apellido: '@Prueba' })],
    });
    const dir = await informeDe(armar(d, fotoDePrueba()), d);
    for (const archivo of ['alumnas.csv', 'paquetes.csv', 'reservas-entran.csv', 'reservas-no-entran.csv', 'reservas-otras.csv', 'paquetes-fuera.csv', 'pendientes.csv']) {
      expect((await readFile(path.join(dir, archivo), 'utf8')).startsWith('\uFEFF'), archivo).toBe(true);
    }
    expect((await readFile(path.join(dir, 'plan.json'), 'utf8')).startsWith('{')).toBe(true);
    const alumna = (await csv(dir, 'alumnas.csv')).filas[0];
    expect(alumna).toMatchObject({ nombre: `'=HYPERLINK("x")`, apellido: "'@Prueba", telefono: "'+52 998 123 4567" });
    expect((await csv(dir, 'reservas-entran.csv')).filas[0].nombre).toBe(`'=HYPERLINK("x") @Prueba`);
  });

  it('14 · entran + no entran + otras = las citas desde el corte, sin canceladas', async () => {
    const d = datosDePrueba({
      reservas: [
        base.reservas[0],
        reserva({ idAcuity: 'A-2', hora: '10:00' }), // sin clase
        reserva({ idAcuity: 'A-3', tipo: 'Privada', hora: '12:00' }), // otras
        reserva({ idAcuity: 'A-4', cancelada: true }), // cancelada: no cuenta
        reserva({ idAcuity: 'A-5', fecha: '2026-12-28' }), // antes del corte: no cuenta
      ],
    });
    const dir = await informeDe(armar(d, fotoDePrueba()), d);
    const ids = (
      await Promise.all(['reservas-entran.csv', 'reservas-no-entran.csv', 'reservas-otras.csv'].map(async (a) => (await csv(dir, a)).filas.map((x) => x.id_acuity)))
    ).flat();
    expect(ids.sort()).toEqual(['A-1', 'A-2', 'A-3']);
  });

  it('15 · la suelta se nombra por su cita en los CSV, y en plan.json se queda su código', async () => {
    const d = datosDePrueba({
      paquetes: [],
      mapa: [],
      reservas: [reserva({ idAcuity: 'A-5', codigo: '', pagada: true })],
    });
    const plan = armar(d, fotoDePrueba());
    expect(plan.paquetes.map((p) => p.codigo)).toEqual(['suelta:A-5']);
    const dir = await informeDe(plan, d);
    expect((await csv(dir, 'paquetes.csv')).filas[0].codigo).toBe('Clase suelta (cita A-5)');
    expect((await csv(dir, 'alumnas.csv')).filas[0].paquetes).toBe('Clase suelta (cita A-5)');
    expect((await csv(dir, 'reservas-entran.csv')).filas[0].paquete).toBe('Clase suelta (cita A-5)');
    expect((await leerPlan(dir)).paquetes[0].codigo).toBe('suelta:A-5');
  });

  it('16 · paquete vencido antes del corte: si su reserva no entra, solo otra clase de ese mismo día', async () => {
    const d = datosDePrueba({
      paquetes: [paquete({ codigo: 'P-1', restantes: 4, venceEl: '2026-12-20' })],
      reservas: [reserva({ idAcuity: 'A-1', codigo: 'P-1', fecha: DIA, hora: '10:00' })],
    });
    const plan = armar(d, fotoDePrueba());
    expect(plan.reservas[0].motivo).toBe('sin_clase');
    expect(plan.paquetes[0].expiresOn).toBe(DIA);
    const fila = (await csv(await informeDe(plan, d), 'reservas-no-entran.csv')).filas[0];
    expect(fila.que_hacer).toBe('Ofrecerle otra clase; la clase quedó en su saldo; su paquete vence ese día: solo otra clase de ese mismo día');
  });

  it('16b · decisión A: la reserva de otra con un código vencido dice que la clase no se le da a nadie', async () => {
    const d = datosDePrueba({
      clientas: [...base.clientas, { ...bea, fila: 3 }],
      paquetes: [paquete({ codigo: 'P-1', restantes: 4, venceEl: '2026-12-20' })],
      reservas: [reserva({ idAcuity: 'A-1', codigo: 'P-1', fecha: DIA, hora: '08:00' }), reserva({ idAcuity: 'B-1', ...bea, codigo: 'P-1', fecha: DIA, hora: '09:00' })],
      decisiones: [...base.decisiones, { caso: 'codigo', clave: 'P-1', decision: 'de_quien_compro', correo: null }],
    });
    const plan = armar(d, fotoDePrueba());
    const fila = (await csv(await informeDe(plan, d), 'reservas-no-entran.csv')).filas.find((x) => x.id_acuity === 'B-1')!;
    expect(fila).toMatchObject({
      motivo: 'Usaba el paquete de otra persona',
      que_hacer: 'Usaba el paquete P-1 de ana@ejemplo.mx, que venció el 20 de diciembre en Acuity: la clase no se le da a nadie; venderle o reservarle con su propio paquete',
    });
    // En paquetes.csv, la de Ana con su sola reserva.
    expect((await csv(await informeDe(plan, d), 'paquetes.csv')).filas[0]).toMatchObject({ reservas_desde_el_corte: '1', clases_que_se_le_dan: '1' });
  });

  it('17 · la muestra que no se trae lleva su propio texto', async () => {
    const d = datosDePrueba({
      paquetes: [paquete({ codigo: 'M-1', producto: 'Clase muestra', restantes: 1 })],
      reservas: [reserva({ idAcuity: 'A-M', codigo: 'M-1' })],
      mapa: [{ producto: 'Clase muestra', tipoLuma: 'muestra', nombreEnLuma: '', motivo: '' }],
    });
    const plan = armar(d, fotoDePrueba({ muestras: { correos: new Set(['ana@ejemplo.mx']), celulares: new Set() } }));
    expect(plan.reservas[0].motivo).toBe('regla_del_paquete');
    const fila = (await csv(await informeDe(plan, d), 'reservas-no-entran.csv')).filas[0];
    expect(fila.que_hacer).toBe('Ya había tomado su clase muestra, así que esta no se trajo: venderle su clase en el estudio y reservarle desde el panel');
  });

  it('el resumen cuenta los paquetes que se saltan por vencidos o sin clases, y cuántos traían clases sin usar', async () => {
    const { d, f } = escenario();
    d.paquetes.push(
      paquete({ codigo: 'V-1', correo: ana.correo, restantes: 9, venceEl: '2026-01-07', compradoEl: null, fila: 5 }),
      paquete({ codigo: 'V-2', correo: bea.correo, restantes: 0, venceEl: '2026-12-10', compradoEl: null, fila: 6 }),
      paquete({ codigo: 'V-3', correo: cris.correo, restantes: 0, fila: 7 }),
    );
    const resumen = async (x: DatosAcuity) => readFile(path.join(await escribirInforme(await nuevaCarpeta(), armar(x, f), { datos: x, ahora: AHORA_SECO }), 'resumen.md'), 'utf8');
    expect(await resumen(d)).toContain('- Paquetes que no se traen por vencidos o sin clases: 3 (ver paquetes-fuera.csv). **1 traía clases sin usar: revisa cuándo vence en Acuity.**');
    d.paquetes = d.paquetes.filter((p) => p.codigo !== 'V-1');
    const sinClases = await resumen(d);
    expect(sinClases).toContain('- Paquetes que no se traen por vencidos o sin clases: 2 (ver paquetes-fuera.csv).');
    expect(sinClases).not.toContain('sin usar');
    expect(await resumen(escenario().d)).not.toContain('por vencidos o sin clases');
  });
});
