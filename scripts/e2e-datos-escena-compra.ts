import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { and, asc, desc, eq, gt, inArray, lte } from 'drizzle-orm';
import sharp from 'sharp';
import type { Db } from '../src/db';
import {
  booking,
  cashMovement,
  classSession,
  creditMovement,
  packageType,
  payment,
  receipt,
  reformer,
  refund,
  sale,
  saleLine,
  setting,
  student,
  studentAccount,
  studentHealth,
  studentPackage,
  teamMember,
  waitlistEntry,
} from '../src/db/schema';
import { TERMS_VERSION } from '../src/lib/alumna/legal';
import { book } from '../src/lib/booking/book';
import { cancelBooking } from '../src/lib/booking/cancel';
import { freeReformers, inBookingTx } from '../src/lib/booking/core';
import { reservaCerrada } from '../src/lib/booking/decide';
import { grantPackage, grantPackageTx } from '../src/lib/booking/packages';
import { addDays, studioDate, studioInstant, studioTime } from '../src/lib/booking/time';
import { getBookingRules, guardarReglasTx } from '../src/lib/booking/rules';
import { joinWaitlist } from '../src/lib/booking/waitlist';
import { empezarCompra } from '../src/lib/compra/empezar';
import { revisarCompra } from '../src/lib/compra/revisar';
import { logAudit } from '../src/lib/audit';
import { cancelarReciboTx, emitirReciboPagoTx } from '../src/lib/dinero/recibo';
import { getReglasDinero, REGLAS_DINERO_KEY } from '../src/lib/dinero/reglas';
import { aRevisarTx } from '../src/lib/dinero/revisar';
import { formatMXN } from '../src/lib/formato-dinero';
import { getLegalTexts } from '../src/lib/legal/texts';
import { recibirAviso } from '../src/lib/pagos/aviso';
import { nuevoPagoPendienteTx, pedirCobro } from '../src/lib/pagos/cobrar';
import { conductorParaCobrar } from '../src/lib/pagos/conductores';
import { direccionDeCompra, runPagosTick } from '../src/lib/pagos/reloj';
import { accionSimulada, marcarSimuladoRedirigido, type AccionSimulado } from '../src/lib/pagos/simulado';
import { PasarelaLentaError, type Conductor } from '../src/lib/pagos/tipos';
import type { MotivoRechazo } from '../src/db/schema';

/*
 * La escena del dibujo de la compra (plan de las pantallas de la compra, T0, R9 y R11). Solo con E2E_ESCENA_COMPRA=1 (la
 * enciende scripts/e2e-prepare.ts, al final): enciende el cobro en línea, cambia la coach y la foto de las clases de las
 * 10:00 que usa y siembra cuentas que otras pruebas no esperan. Sin la bandera no se crea nada.
 *
 * Todo con los servicios de verdad (`empezarCompra`, el simulado con su aviso firmado, `revisarCompra`, `runPagosTick`,
 * `book`, `joinWaitlist`, `cancelBooking`), cada paso con su `now` en el pasado reciente y en orden: el estado de cada
 * compra lo calcula el servidor al leerla. Lo que ningún servicio de esta rama hace (anular y rehacer una venta, la venta
 * de caja, la compra en línea de la clase muestra, que `empezarCompra` no deja empezar) se escribe en filas como lo dejan
 * los ayudantes de las pruebas (tests/helpers/dinero.ts), con sus CHECK.
 *
 * Lo que depende de la hora (R11): la venta, el lugar apartado y la oferta de la lista no se pueden alargar después (sus
 * filas no se editan: `sale_inmutable`, `payment_hold_inmutable`), así que la escena sube sus ajustes a lo más que dejan
 * (`minutosCobro` 60, `minutosApartado` 20, `esperaMinutosOferta` 240) y siembra lo abierto al final, con la hora de la
 * siembra. Desde ella: el lugar de «por pagar con lugar» aguanta `MINUTOS_LUGAR` minutos (luego la pantalla pasa a
 * «Revisando tu lugar» y, tras la gracia, a «por pagar sin lugar»); las ventas abiertas y los rechazos de «muchos
 * intentos», unos 50 minutos; la oferta de «tomar mi lugar», casi 4 horas. Los relojes del servidor no corren en las
 * pruebas (`src/instrumentation.ts`): nada cambia solo, salvo lo que la pantalla calcula con la hora. La hora que la
 * pantalla enseñe («hasta las …») es la de la siembra: las fotos fijan el reloj de la página (R11, `page.clock`).
 */

/** La contraseña de todas las cuentas de la escena. */
export const CONTRASENA_ESCENA_COMPRA = 'Reformer2026';
/** El «hoy» del dibujo y de la Red (`RED_HORA`, scripts/red.cjs): las fechas del dibujo se cuentan desde aquí. */
const HOY_DEL_DIBUJO = '2026-12-09';
/** Los ajustes de la escena, lo más que dejan (`reglasDineroSchema`, `bookingRulesSchema`): ver arriba. */
const MINUTOS_COBRO = 60;
export const MINUTOS_LUGAR = 20;
const MINUTOS_OFERTA = 240;

type Uso = 'foto' | 'e2e';
type Cuenta = { email: string; caso: string; uso: Uso; que: string };
const foto = (clave: string, caso: string, que: string): Cuenta => ({ email: `compra-${clave}@prueba.mx`, caso, uso: 'foto', que });

/**
 * Cada cuenta de la escena (R11): su correo, su caso y su uso. **Las de `foto` no las toca ninguna e2e** (solo se leen;
 * sirven a los dos anchos, salvo las cuatro del principio, que van por proyecto como pide el plan). Las de `e2e` van una
 * por proyecto (`telefono`, `computadora`): cada una hace una sola compra. Todas son «Sofía Martínez», con contraseña
 * `CONTRASENA_ESCENA_COMPRA`, los Términos aceptados y su salud contestada. Los ids (alumna, venta, clase, reformer)
 * quedan en tests/e2e/fixtures/escena-compra.json, que escribe e2e-prepare.ts.
 *
 * Las dos formas de Pago en el mismo servidor (paso 5): el servidor corre con PAGOS_SIMULADO_PANTALLA=embebido, así que
 * toda compra nueva enseña la pieza de prueba dentro de la app. Las compras marcadas aquí con `marcarSimuladoRedirigido`
 * (`irAPagar` y `e2eRedirigido`) enseñan «Ir a pagar», que lleva a /dev/pasarela/<ref>?volver=… y regresa a la compra
 * con `?volvio=1` tras pagar, rechazar o vencer.
 */
export const ESCENA_COMPRA = {
  // Por proyecto: la compra empieza desde Tu cuenta o el Horario.
  terminado: (p: Proyecto) => ({ email: `compra-terminado-${p}@prueba.mx`, caso: 'terminado', uso: 'foto' as Uso, que: 'paquete de 8 clases del 15 nov, 8 de 8 tomadas' }),
  nunca: (p: Proyecto) => ({ email: `compra-nunca-${p}@prueba.mx`, caso: 'nunca', uso: 'foto' as Uso, que: 'sin paquete y sin clase tomada; su lista de recibos, vacía' }),
  vence: (p: Proyecto) => ({ email: `compra-vence-${p}@prueba.mx`, caso: 'vence', uso: 'foto' as Uso, que: 'paquete de 8 clases que vence el día antes de `claseVence`' }),
  vigente: (p: Proyecto) => ({ email: `compra-vigente-${p}@prueba.mx`, caso: 'vigente', uso: 'foto' as Uso, que: '12 clases, 10 de 12, vence en 15 días («empieza cuando se acabe el que tienes»)' }),
  // Una por estado de la compra (VistaCompra), para los dos anchos.
  porPagarConLugar: foto('por-pagar-con-lugar', 'por_pagar_con_lugar', 'lugar apartado en `clase` (la primera de las 10:00 con Mary Tere), reformer 3'),
  porPagarSinLugar: foto('por-pagar-sin-lugar', 'por_pagar_sin_lugar', 'sin clase'),
  porPagarPerdioTiempo: foto('por-pagar-perdio', 'por_pagar_sin_lugar', 'su lugar en `clase` (no el reformer 3) venció por tiempo (porQuePerdio «tiempo»)'),
  irAPagar: foto('ir-a-pagar', 'por_pagar_sin_lugar', 'sin clase, marcada para «Ir a pagar» (la página de prueba)'),
  sinAbrir: foto('sin-abrir', 'sin_abrir', 'la pasarela no abrió el pago'),
  confirmando: foto('confirmando', 'confirmando', 'su pago en proceso; también la tarjeta «Confirmando tu pago» de Pagos y recibos'),
  noPasoFondos: foto('no-paso-fondos', 'no_paso', 'motivo fondos'),
  noPasoDatos: foto('no-paso-datos', 'no_paso', 'motivo datos'),
  noPasoVencida: foto('no-paso-vencida', 'no_paso', 'motivo vencida'),
  noPasoVerificacion: foto('no-paso-verificacion', 'no_paso', 'motivo verificacion'),
  noPasoBanco: foto('no-paso-banco', 'no_paso', 'motivo banco'),
  noPasoTecnico: foto('no-paso-tecnico', 'no_paso', 'motivo tecnico'),
  muchosIntentos: foto('muchos-intentos', 'muchos_intentos', 'cinco rechazos en la última hora'),
  cerrada: foto('cerrada', 'cerrada', 'su venta venció sin pago'),
  anulada: foto('anulada', 'anulada', 'pagada y anulada por el estudio (recibo cancelado)'),
  pagadaSinClase: foto('pagada-sin-clase', 'pagada_sin_clase', '12 clases sin clase; su lista de recibos, «una sola»'),
  pagadaConReserva: foto('pagada-con-reserva', 'pagada_con_reserva', 'reservada en `clase2`, en el reformer 3 si estaba libre (dice cuál en el JSON)'),
  pagadaPerdioLugar: foto('pagada-perdio-lugar', 'pagada_perdio_lugar', 'pagó a tiempo, el aviso llegó tarde y `llena` ya no tenía lugar'),
  pagadaReservar: foto('pagada-reservar', 'pagada_clase_pendiente', 'claseDespues «reservar»: pagó tarde y `clase` sigue con lugar'),
  pagadaTomarMiLugar: foto('pagada-tomar-mi-lugar', 'pagada_clase_pendiente', 'claseDespues «tomar_mi_lugar»: oferta viva de la lista en `llena2`'),
  pagadaElegirOtra: foto('pagada-elegir-otra', 'pagada_clase_pendiente', 'claseDespues «elegir_otra»: pagó tarde y `llena` está llena'),
  sinEntregar: foto('sin-entregar', 'pagada_sin_entregar', 'la clase muestra pagada en línea cuando ya la había tomado ($150)'),
  // Pagos y recibos.
  recibos: foto('recibos', 'recibos', 'los cinco del dibujo: 12 clases 30 nov, 8 clases 15 nov y 1 oct, suelta 12 sep, 16 clases 3 ago con devolución'),
  reciboRecepcion: foto('recibo-recepcion', 'recibos', 'una sola compra, de recepción (efectivo)'),
  recibosCambios: foto('recibos-cambios', 'recibos', 'un recibo sustituido (venta rehecha) y uno cancelado (venta anulada), de recepción'),
  // «Este pago sí se cobró» (R15, DIBUJO-r): la compra A (12 clases, 30 nov) se canceló al empezar la B (también de 12), la B
  // se pagó y el pago de A llegó después. Sus recibos: la B, la A y dos viejas (8 clases terminado, suelta vencida).
  cobradaDeMas: foto('cobrada-de-mas', 'cobrada_de_mas', 'la A cancelada con su pago cobrado de más ($2,100); la B pagada le dio el paquete (12 de 12)'),
  // Las e2e, una por proyecto y una compra cada una.
  e2ePagar: (p: Proyecto) => e2e('pagar', p, 'paga con la pieza y llega a su resultado'),
  e2eRechazo: (p: Proyecto) => e2e('rechazo', p, 'su pago no pasa'),
  e2eVencer: (p: Proyecto) => e2e('vencer', p, 'su compra vence'),
  e2eLlena: (p: Proyecto) => e2e('llena', p, 'intenta comprar con `llena` (sin lugar) y con `cerro`'),
  e2eReservar: (p: Proyecto) => e2e('reservar', p, 'reserva desde el resultado'),
  e2eAjeno: (p: Proyecto) => e2e('ajeno', p, 'abre los recibos de `recibos` (no son suyos): 404'),
  e2eRedirigido: (p: Proyecto) => e2e('redirigido', p, 'compra abierta sin clase, marcada para «Ir a pagar»: paga en /dev/pasarela y vuelve'),
} as const;
export type Proyecto = 'telefono' | 'computadora';
export const PROYECTOS: readonly Proyecto[] = ['telefono', 'computadora'];
function e2e(caso: string, p: Proyecto, que: string): Cuenta {
  return { email: `compra-e2e-${caso}-${p}@prueba.mx`, caso, uso: 'e2e', que };
}

/** Lo que deja la escena para las pruebas (tests/e2e/fixtures/escena-compra.json). */
export type DatosEscenaCompra = {
  clases: Record<'clase' | 'clase2' | 'llena' | 'llena2' | 'claseVence', { id: string; startsAt: string }> & { cerro: { id: string; startsAt: string } | null };
  /** `pagadaId`: solo en `cobradaDeMas`, la compra B (la que sí le dio el paquete). */
  cuentas: Record<string, { email: string; studentId: string; saleId: string | null; reformer: number | null; classId: string | null; pagadaId?: string }>;
  /** Lo que la escena no pudo sembrar, con su porqué. */
  sinSembrar: string[];
};

const MIN = 60_000;
const MOTIVOS: readonly MotivoRechazo[] = ['fondos', 'datos', 'vencida', 'verificacion', 'banco', 'tecnico'];

/** Una fecha del dibujo contada desde el «hoy» de la corrida: con la Red (`RED_HORA`, 9 dic) sale la misma del dibujo. */
function delDibujo(hoy: string, fecha: string): string {
  const dias = Math.round((Date.parse(`${fecha}T12:00:00Z`) - Date.parse(`${HOY_DEL_DIBUJO}T12:00:00Z`)) / 86_400_000);
  return addDays(hoy, dias);
}

type Clase = { id: string; startsAt: Date };
type Opciones = {
  /** La foto de Mary Tere (la del dibujo). Las pruebas de Vitest no la ponen (no hay disco de fotos). */
  foto?: boolean;
  /** Cifra la contraseña (better-auth/crypto). Sin ella, las cuentas no llevan contraseña (Vitest). */
  cifrar?: (contrasena: string) => Promise<string>;
};

export async function prepararEscenaCompra(db: Db, ahora: Date, opts: Opciones = {}): Promise<DatosEscenaCompra> {
  if (process.env.PAYMENTS_PROVIDER?.trim() !== 'simulado' || !process.env.PAGOS_SIMULADO_LLAVE?.trim()) {
    throw new Error('Escena de la compra: falta PAYMENTS_PROVIDER=simulado o PAGOS_SIMULADO_LLAVE (playwright.config.ts las pone con E2E_ESCENA_COMPRA=1).');
  }
  const R = ahora.getTime();
  const m = (n: number) => new Date(R + n * MIN);
  const hoy = studioDate(ahora);
  const sinSembrar: string[] = [
    '«8 clases de tarde» ($1,300, caso noalc): un paquete no tiene horario en esta rama (package_type no guarda «solo en la tarde»); si se sembrara visible, saldría en la lista de todas las alumnas.',
    'porQuePerdio «clase_movida» y «reformer_fuera», y «Tu lugar cambió» (reformerCambio): mover la clase o sacar un reformer de uso cambia la escena de todas; T11 dice qué guarda el servidor.',
  ];
  const sistema = { kind: 'sistema' } as const;
  const cuentas: DatosEscenaCompra['cuentas'] = {};

  // 1. Cobrar en línea, encendido (con tarjeta), y los tiempos más largos que dejan los ajustes (los minutos del cobro
  // primero: el lugar no puede durar más que el cobro).
  const reglas = await getReglasDinero(db);
  const valor = { ...reglas, enLinea: { activo: true, formas: ['tarjeta'], minutosCobro: MINUTOS_COBRO } };
  await db.insert(setting).values({ key: REGLAS_DINERO_KEY, value: valor }).onConflictDoUpdate({ target: setting.key, set: { value: valor, updatedAt: ahora } });
  await inBookingTx(db, (tx) => guardarReglasTx(tx, null, ahora, () => ({ minutosApartado: MINUTOS_LUGAR, esperaMinutosOferta: MINUTOS_OFERTA })));

  // 2. Los paquetes del dibujo (los de la carga ya traen estos precios; se fijan por si una prueba los movió).
  const PAQUETES = [
    { key: 'muestra', priceCents: 15000, classes: 1, validityDays: 30, recommended: false },
    { key: 'suelta', priceCents: 20000, classes: 1, validityDays: 30, recommended: false },
    { key: '8', priceCents: 145000, classes: 8, validityDays: 30, recommended: false },
    { key: '12', priceCents: 210000, classes: 12, validityDays: 30, recommended: true },
    { key: '16', priceCents: 265000, classes: 16, validityDays: 45, recommended: false },
    { key: 'ilimitado', priceCents: 340000, classes: null, validityDays: 30, recommended: false },
  ];
  for (const p of PAQUETES) {
    const hechos = await db.update(packageType).set({ priceCents: p.priceCents, classes: p.classes, validityDays: p.validityDays, recommended: p.recommended, visible: true }).where(eq(packageType.key, p.key)).returning({ id: packageType.id });
    if (hechos.length === 0) throw new Error(`Escena de la compra: no está el paquete «${p.key}» de la carga.`);
  }
  const tipos = new Map((await db.select().from(packageType)).map((t) => [t.key, t]));
  const tipo = (key: string) => tipos.get(key)!;

  // 3. Mary Tere, con su foto (la del dibujo), en las clases de la escena.
  const [mary] = await db.select({ id: teamMember.id }).from(teamMember).where(eq(teamMember.name, 'Mary Tere'));
  if (!mary) throw new Error('Escena de la compra: no está la ficha de Mary Tere.');
  if (opts.foto) {
    const { diskStorage } = await import('../src/lib/photos/storage');
    const { storePhoto } = await import('../src/lib/photos/service');
    const { refreshStartupPublication } = await import('../src/lib/publish/startup');
    const retrato = await sharp(readFileSync('docs/diseno/p3/_fuente/.cache/p-mt.webp')).resize(1000, 1500).jpeg({ quality: 92 }).toBuffer();
    const f = await storePhoto(db, diskStorage(), retrato, 'equipo', 'center', null);
    await db.update(teamMember).set({ photoId: f.id }).where(eq(teamMember.id, mary.id));
    await refreshStartupPublication(db);
  }
  const equipo = { kind: 'equipo', id: mary.id } as const;
  const reformers = await db.select({ id: reformer.id, number: reformer.number }).from(reformer).where(eq(reformer.inUse, true)).orderBy(asc(reformer.number));
  const tres = reformers.find((r) => r.number === 3);
  if (!tres) throw new Error('Escena de la compra: no está el reformer 3.');
  const numero = (id: string) => reformers.find((r) => r.id === id)?.number ?? null;

  // 4. Las clases: las de las 10:00 que vienen, en orden (R11: la de la escena es la primera con el reformer 3 libre).
  const reglasReserva = await getBookingRules(db);
  const deLas10 = (await db
    .select({ id: classSession.id, startsAt: classSession.startsAt })
    .from(classSession)
    .where(and(gt(classSession.startsAt, m(5)), eq(classSession.status, 'programada')))
    .orderBy(asc(classSession.startsAt))).filter((c) => studioTime(c.startsAt) === '10:00' && c.startsAt.getTime() < R + 6 * 86_400_000 && !reservaCerrada(c.startsAt, ahora, reglasReserva));
  const libres = async (c: Clase) => freeReformers(db, c.id);
  const usadas = new Set<string>();
  const elegir = async (que: string, cumple: (l: { id: string; number: number }[]) => boolean): Promise<Clase> => {
    for (const c of deLas10) {
      if (usadas.has(c.id)) continue;
      if (cumple(await libres(c))) {
        usadas.add(c.id);
        await db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, c.id));
        return c;
      }
    }
    throw new Error(`Escena de la compra: no hay una clase de las 10:00 para «${que}» en los próximos 6 días.`);
  };
  const conTres = (l: { number: number }[]) => l.some((r) => r.number === 3);
  const clase = await elegir('clase', (l) => conTres(l) && l.length >= 2);
  // Las demás, la siguiente con lugar (el reformer 3, si está libre: «pagada con reserva» lo prefiere).
  const clase2 = await elegir('clase2', (l) => l.length >= 1);
  const llena = await elegir('llena', (l) => l.length >= 1);
  const llena2 = await elegir('llena2', (l) => l.length >= 1);
  // La de «vence»: de pasado mañana en adelante, con lugar y fuera de las que se llenan (si no hay, la de `clase2`).
  let claseVence: Clase = clase2;
  for (const c of deLas10) {
    if (studioDate(c.startsAt) < addDays(hoy, 2) || c.id === llena.id || c.id === llena2.id || (await libres(c)).length < 2) continue;
    claseVence = c;
    await db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, c.id));
    break;
  }
  // La que ya cerró (caso `cerro`): cerrada para reservar con la regla de verdad (`reservaCerrada`), de preferencia la de las
  // 10:00 de hoy, con Mary Tere como las demás. El horizonte solo arma clases que no han empezado: si la de las 10:00 de hoy
  // ya cerró y no está, se crea como las clases pasadas de e2e-prepare (sin horario, cerrada por el reloj si ya terminó). Si
  // aún no cierra (la siembra corre antes de las 10:00), la más reciente que ya cerró, de hoy o de antes.
  const cerradas = (await db
    .select({ id: classSession.id, startsAt: classSession.startsAt })
    .from(classSession)
    .where(and(lte(classSession.startsAt, new Date(R + reglasReserva.cierraMinutos * MIN)), eq(classSession.status, 'programada')))
    .orderBy(desc(classSession.startsAt))
    .limit(20)).filter((c) => reservaCerrada(c.startsAt, ahora, reglasReserva));
  const hoyALas10 = studioInstant(hoy, '10:00');
  let cerro: Clase | null = cerradas.find((c) => c.startsAt.getTime() === hoyALas10.getTime()) ?? null;
  if (!cerro && reservaCerrada(hoyALas10, ahora, reglasReserva)) {
    const termino = hoyALas10.getTime() + 50 * MIN <= R;
    const [row] = await db
      .insert(classSession)
      .values({ localDate: hoy, startsAt: hoyALas10, durationMinutes: 50, coachId: mary.id, closedAt: termino ? ahora : null })
      .returning({ id: classSession.id, startsAt: classSession.startsAt });
    cerro = row;
  }
  cerro ??= cerradas[0] ?? null;
  if (cerro) await db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, cerro.id));
  else sinSembrar.push('`cerro`: no hay ninguna clase que ya cerró en la base y la de las 10:00 de hoy todavía no cierra.');

  // 5. Las cuentas.
  const consentVersion = (await getLegalTexts(db)).permisoSalud.version;
  let celular = 0;
  const alumna = async (clave: string, c: Cuenta): Promise<string> => {
    const id = randomUUID();
    celular++;
    await db.insert(student).values({
      id,
      name: 'Sofía',
      lastName: 'Martínez',
      email: c.email,
      phone: `+52 998 31${String(celular).padStart(2, '0')} ${String(4000 + celular)}`,
      emailVerified: true,
      birthDate: '1995-03-14',
      termsAcceptedAt: m(-60 * 24 * 200),
      termsVersion: TERMS_VERSION,
      memberSince: delDibujo(hoy, '2026-08-03') < hoy ? delDibujo(hoy, '2026-08-03') : hoy,
      healthAskedAt: m(-60 * 24 * 200),
      passwordOfferedAt: m(-60 * 24 * 200),
    });
    await db.insert(studentHealth).values({ studentId: id, hasInjury: false, injury: '', pregnant: false, consentAt: m(-60 * 24 * 200), consentVersion });
    if (opts.cifrar) {
      await db.insert(studentAccount).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: await opts.cifrar(CONTRASENA_ESCENA_COMPRA) });
    }
    cuentas[clave] = { email: c.email, studentId: id, saleId: null, reformer: null, classId: null };
    return id;
  };
  const anotar = (clave: string, saleId: string, lugar?: { classId: string; reformerId: string }) => {
    cuentas[clave] = { ...cuentas[clave], saleId, classId: lugar?.classId ?? null, reformer: lugar ? numero(lugar.reformerId) : null };
  };
  const relleno = async (n: number) => {
    const id = randomUUID();
    await db.insert(student).values({ id, name: 'Relleno', lastName: `Compra ${n}`, email: `compra-relleno${n}@prueba.mx`, emailVerified: true, phone: `+52 998 319 ${String(5000 + n)}` });
    await grantPackage(db, sistema, { studentId: id, typeKey: '16' }, m(-60 * 24));
    return id;
  };
  let rellenos = 0;

  // 6. Los ayudantes de la compra, con los servicios de verdad.
  const ultimoPago = async (saleId: string) => (await db.select().from(payment).where(eq(payment.saleId, saleId)).orderBy(desc(payment.createdAt), desc(payment.id)).limit(1))[0];
  const comprar = async (clave: string, studentId: string, typeKey: string, now: Date, lugar?: { clase: Clase; reformerId: string }, conductor?: Conductor) => {
    const t = tipo(typeKey);
    const r = await empezarCompra(
      db,
      studentId,
      {
        ventaId: randomUUID(),
        typeId: t.id,
        vio: { priceCents: t.priceCents, classes: t.classes, validityDays: t.validityDays, ...(lugar && { startsAt: lugar.clase.startsAt.toISOString() }) },
        ...(lugar && { classId: lugar.clase.id, reformerId: lugar.reformerId }),
      },
      now,
      conductor ? { conductor } : {},
    );
    if (!r.ok) throw new Error(`Escena de la compra: la de «${clave}» no empezó (${r.motivo}).`);
    anotar(clave, r.saleId, lugar && { classId: lugar.clase.id, reformerId: lugar.reformerId });
    return r.saleId;
  };
  const accion = async (saleId: string, a: AccionSimulado, now: Date, avisoEn: Date = now, motivo?: MotivoRechazo) => {
    const p = await ultimoPago(saleId);
    if (!p?.providerRef) throw new Error(`Escena de la compra: la venta ${saleId} no tiene cobro abierto para «${a}».`);
    const enviar = async (cuerpo: string, encabezados: Headers) => (await recibirAviso(db, { proveedor: 'simulado', cuerpo, encabezados }, avisoEn)).status;
    const { avisos } = await accionSimulada(db, { ref: p.providerRef, accion: a, ...(motivo && { motivo }) }, enviar, now);
    if (avisos.some((s) => s !== 200)) throw new Error(`Escena de la compra: el aviso de «${a}» de la venta ${saleId} no entró (${avisos.join(', ')}).`);
  };
  const revisar = async (studentId: string, saleId: string, now: Date) => {
    await revisarCompra(db, studentId, saleId, now);
  };
  /** Un reformer libre: el que prefiere; si no, el de número más alto que no sea el 3 (el de la escena); si no, el que haya. */
  const libreEn = async (c: Clase, prefiere: number | null = 3) => {
    const l = await libres(c);
    const r = l.find((x) => x.number === prefiere) ?? l.filter((x) => x.number !== 3).at(-1) ?? l.at(-1);
    if (!r) throw new Error('Escena de la compra: la clase ya no tiene lugar.');
    return r.id;
  };
  /** Llena la clase con alumnas de relleno (las reserva Mary Tere) hasta dejar `dejar` reformers libres. */
  const llenar = async (c: Clase, dejar: number, now: Date) => {
    const l = await libres(c);
    const reservas: { studentId: string; bookingId: string }[] = [];
    for (const r of l.slice(0, Math.max(0, l.length - dejar))) {
      const sid = await relleno(++rellenos);
      const b = await book(db, equipo, { studentId: sid, classId: c.id, reformerId: r.id }, now);
      reservas.push({ studentId: sid, bookingId: b.bookingId });
    }
    return reservas;
  };

  // 7. Los recibos del dibujo (parte p): lo más viejo primero, con el reloj de pagos en su día para la devolución.
  const enDia = (fecha: string, hora = '12:00') => studioInstant(delDibujo(hoy, fecha), hora);
  {
    const sid = await alumna('recibos', ESCENA_COMPRA.recibos);
    const historia: [string, string][] = [['16', '2026-08-03'], ['suelta', '2026-09-12'], ['8', '2026-10-01'], ['8', '2026-11-15'], ['12', '2026-11-30']];
    let primera: string | null = null;
    for (const [key, fecha] of historia) {
      const cuando = enDia(fecha);
      const saleId = await comprar('recibos', sid, key, cuando);
      await accion(saleId, 'pagar', new Date(cuando.getTime() + 2 * MIN));
      primera ??= saleId;
      if (key === '16') {
        // La devolución de $2,650 del 3 ago: Devolver (3d) la deja `pendiente`; el reloj de pagos la pide a la pasarela (a los 5
        // minutos, `REEMBOLSO_VIEJO_MIN`) y su
        // aviso `reembolso.hecho` la cierra con su comprobante «D-».
        const p = (await db.select().from(payment).where(and(eq(payment.saleId, saleId), eq(payment.status, 'pagado'))))[0];
        const [r] = await db
          .insert(refund)
          .values({ saleId, saleLineId: null, paymentId: p.id, method: 'pasarela', amountCents: 265000, status: 'pendiente', provider: 'simulado', providerRef: null, classesEffect: 'dejar', classesRemoved: 0, retryOf: null, note: 'Se lo devolvemos a su tarjeta', createdBy: null, createdAt: new Date(cuando.getTime() + 60 * MIN) })
          .returning({ id: refund.id });
        await runPagosTick(db, new Date(cuando.getTime() + 66 * MIN));
        const [conRef] = await db.select({ ref: refund.providerRef }).from(refund).where(eq(refund.id, r.id));
        if (!conRef?.ref) throw new Error('Escena de la compra: el reloj de pagos no pidió la devolución del 3 ago.');
        const enviar = async (cuerpo: string, encabezados: Headers) => (await recibirAviso(db, { proveedor: 'simulado', cuerpo, encabezados }, new Date(cuando.getTime() + 67 * MIN))).status;
        await accionSimulada(db, { ref: conRef.ref, accion: 'reembolso_hecho' }, enviar, new Date(cuando.getTime() + 67 * MIN));
      }
    }
    cuentas.recibos.saleId = primera;
  }
  {
    // «Este pago sí se cobró» (R15, DIBUJO-r). La marca la escribe `cobroPagadoTx` en la rama del panel (a265222b): el pago
    // tardío de una compra cancelada, con otra suya ya pagada después de cancelarla, queda `pagado` con `excess`, la venta
    // sigue `cancelada` y va a «Por revisar» (`pago_de_mas`). Aquí esa última parte se siembra con las mismas filas; lo de
    // antes (A abierta, B la cancela, B pagada) pasa por el camino de verdad.
    const sid = await alumna('cobradaDeMas', ESCENA_COMPRA.cobradaDeMas);
    const suelta = await comprar('cobradaDeMas', sid, 'suelta', enDia('2026-09-12'));
    await accion(suelta, 'pagar', enDia('2026-09-12', '12:02'));
    const ocho = await comprar('cobradaDeMas', sid, '8', enDia('2026-11-15'));
    await accion(ocho, 'pagar', enDia('2026-11-15', '12:02'));
    const [paqOcho] = await db.select({ id: saleLine.packageId }).from(saleLine).where(eq(saleLine.saleId, ocho));
    if (!paqOcho?.id) throw new Error('Escena de la compra: la de 8 clases de «cobradaDeMas» no dio paquete.');
    await db.insert(creditMovement).values({ packageId: paqOcho.id, studentId: sid, delta: -8, reason: 'ajuste', actorKind: 'sistema', note: 'Escena de la compra: 8 de 8 tomadas', createdAt: enDia('2026-11-29') });
    // La B es también de 12 (DIBUJO-r, nota 9): con la A abierta y con tiempo, «empezar» la daría otra vez (la misma); por
    // eso la B empieza pasado el tiempo de la A (`minutosCobro`, 60), con la A todavía abierta: la cancela al empezar.
    const a = await comprar('cobradaDeMas', sid, '12', enDia('2026-11-30', '11:00'));
    const b = await comprar('cobradaDeMas', sid, '12', enDia('2026-11-30', '12:05'));
    await accion(b, 'pagar', enDia('2026-11-30', '12:07'));
    const [deA] = await db.select().from(payment).where(eq(payment.saleId, a));
    const [ventaA] = await db.select({ status: sale.status }).from(sale).where(eq(sale.id, a));
    if (ventaA?.status !== 'cancelada' || deA?.status !== 'vencido' || !deA.providerRef) {
      throw new Error(`Escena de la compra: la compra A de «cobradaDeMas» no quedó cancelada con su pago vencido (${ventaA?.status}, ${deA?.status}).`);
    }
    const llego = enDia('2026-11-30', '12:20');
    await db.transaction(async (tx) => {
      await tx.update(payment).set({ status: 'pagado', paidAt: llego, excess: true }).where(eq(payment.id, deA.id));
      await aRevisarTx(tx, { kind: 'pago_de_mas', paymentId: deA.id, saleId: a });
      await logAudit(tx, { actorId: null, action: 'venta.pago_de_mas', entity: 'venta', entityId: a, summary: `Llegó un pago de más de ${formatMXN(deA.amountCents)} de la escena de la compra` });
    });
    cuentas.cobradaDeMas.saleId = a;
    cuentas.cobradaDeMas.pagadaId = b;
  }

  // Las de recepción: una sola de recepción; y un recibo sustituido (venta rehecha) y uno cancelado (venta anulada).
  const ventaDeCaja = async (studentId: string, typeKey: string, now: Date, opciones: { conPaquete?: boolean } = {}) =>
    inBookingTx(db, async (tx) => {
      const t = tipo(typeKey);
      const pkg = opciones.conPaquete === false ? null : await grantPackageTx(tx, sistema, { studentId, typeKey }, now);
      const saleId = randomUUID();
      await tx.insert(sale).values({ id: saleId, studentId, buyerName: null, channel: 'caja', status: 'pagada', listTotalCents: t.priceCents, discountCents: 0, totalCents: t.priceCents, cortesia: false, expiresAt: null, createdBy: null, createdAt: now, paidAt: now, migrated: false });
      await tx.insert(saleLine).values({ saleId, position: 1, kind: 'paquete', packageTypeId: t.id, name: t.name, classes: t.classes, validityDays: t.validityDays, isTrial: t.isTrial, listPriceCents: t.priceCents, discountCents: 0, totalCents: t.priceCents, cortesia: false, packageId: pkg?.id ?? null });
      const [p] = await tx.insert(payment).values({ saleId, method: 'efectivo', amountCents: t.priceCents, status: 'pagado', provider: null, providerRef: null, excess: false, registeredBy: null, createdAt: now, paidAt: now }).returning({ id: payment.id });
      await tx.insert(cashMovement).values({ kind: 'cobro', method: 'efectivo', amountCents: t.priceCents, paymentId: p.id, refundId: null, saleId, note: null, cutId: null, createdBy: null, createdAt: now });
      const recibo = await emitirReciboPagoTx(tx, saleId, now);
      return { saleId, packageId: pkg?.id ?? null, paymentId: p.id, receiptId: recibo!.receiptId };
    });
  {
    const sid = await alumna('reciboRecepcion', ESCENA_COMPRA.reciboRecepcion);
    const v = await ventaDeCaja(sid, '8', enDia('2026-11-15', '18:30'));
    cuentas.reciboRecepcion.saleId = v.saleId;
  }
  {
    const sid = await alumna('recibosCambios', ESCENA_COMPRA.recibosCambios);
    // Sustituido: una venta de 8 clases rehecha (Rehacer, 3c) en otra de 8 clases; el recibo viejo apunta al nuevo. El
    // paquete va con la venta nueva (un paquete es de un solo renglón).
    const vieja = await ventaDeCaja(sid, '8', enDia('2026-10-01', '09:30'), { conPaquete: false });
    const cuandoRehace = enDia('2026-10-01', '09:45');
    await inBookingTx(db, async (tx) => {
      const t = tipo('8');
      const pkg = await grantPackageTx(tx, sistema, { studentId: sid, typeKey: '8' }, cuandoRehace);
      const nueva = randomUUID();
      await tx.insert(sale).values({ id: nueva, studentId: sid, buyerName: null, channel: 'caja', status: 'pagada', listTotalCents: t.priceCents, discountCents: 0, totalCents: t.priceCents, cortesia: false, expiresAt: null, createdBy: null, createdAt: cuandoRehace, paidAt: cuandoRehace, migrated: false });
      await tx.insert(saleLine).values({ saleId: nueva, position: 1, kind: 'paquete', packageTypeId: t.id, name: t.name, classes: t.classes, validityDays: t.validityDays, isTrial: false, listPriceCents: t.priceCents, discountCents: 0, totalCents: t.priceCents, cortesia: false, packageId: pkg.id });
      await tx.insert(payment).values({ saleId: nueva, method: 'traspaso', amountCents: t.priceCents, status: 'pagado', provider: null, providerRef: null, excess: false, fromPaymentId: vieja.paymentId, originPaymentId: vieja.paymentId, registeredBy: null, createdAt: cuandoRehace, paidAt: cuandoRehace });
      await tx.update(sale).set({ status: 'anulada', voidedAt: cuandoRehace, voidedBy: 'gerencia', voidKind: 'rehecha', voidNote: 'Cambió la fecha de inicio', replacedBy: nueva }).where(eq(sale.id, vieja.saleId));
      const recibo = await emitirReciboPagoTx(tx, nueva, cuandoRehace);
      await tx.update(receipt).set({ status: 'sustituido', replacedBy: recibo!.receiptId }).where(eq(receipt.id, vieja.receiptId));
    });
    // Cancelado: una de suelta anulada (3c), con su paquete anulado y su recibo cancelado.
    const anulada = await ventaDeCaja(sid, 'suelta', enDia('2026-09-12', '19:00'));
    const cuandoAnula = enDia('2026-09-12', '19:20');
    await inBookingTx(db, async (tx) => {
      await tx.update(sale).set({ status: 'anulada', voidedAt: cuandoAnula, voidedBy: 'gerencia', voidKind: 'anulada', voidNote: 'Se cobró dos veces' }).where(eq(sale.id, anulada.saleId));
      await tx.update(studentPackage).set({ voidedAt: cuandoAnula, voidedBy: 'gerencia', voidReason: 'Venta anulada' }).where(eq(studentPackage.id, anulada.packageId!));
      await cancelarReciboTx(tx, anulada.receiptId);
    });
    cuentas.recibosCambios.saleId = vieja.saleId;
  }

  // 8. Los cuatro casos de la compra, por proyecto.
  for (const p of PROYECTOS) {
    // terminado: 8 clases del 15 nov, las 8 tomadas.
    {
      const sid = await alumna(`terminado-${p}`, ESCENA_COMPRA.terminado(p));
      const empieza = delDibujo(hoy, '2026-11-15');
      const pkg = await grantPackage(db, sistema, { studentId: sid, typeKey: '8', startsOn: empieza }, studioInstant(empieza, '12:00'));
      await db.insert(creditMovement).values({ packageId: pkg, studentId: sid, delta: -8, reason: 'ajuste', actorKind: 'sistema', note: 'Escena de la compra: 8 de 8 tomadas', createdAt: m(-60 * 24) });
    }
    // nunca: nada.
    await alumna(`nunca-${p}`, ESCENA_COMPRA.nunca(p));
    // vence: su paquete vence el día antes de `claseVence`.
    {
      const sid = await alumna(`vence-${p}`, ESCENA_COMPRA.vence(p));
      const vence = addDays(studioDate(claseVence.startsAt), -1);
      const empieza = addDays(vence, -29);
      const pkg = await grantPackage(db, sistema, { studentId: sid, typeKey: '8', startsOn: empieza }, studioInstant(empieza, '12:00'));
      await db.update(studentPackage).set({ expiresOn: vence }).where(eq(studentPackage.id, pkg));
      await db.insert(creditMovement).values({ packageId: pkg, studentId: sid, delta: -5, reason: 'ajuste', actorKind: 'sistema', note: 'Escena de la compra: clases ya tomadas', createdAt: m(-60 * 24) });
    }
    // vigente: 12 clases, 10 de 12.
    {
      const sid = await alumna(`vigente-${p}`, ESCENA_COMPRA.vigente(p));
      const pkg = await grantPackage(db, sistema, { studentId: sid, typeKey: '12', startsOn: addDays(hoy, -15) }, m(-60 * 24 * 15));
      await db.update(studentPackage).set({ expiresOn: addDays(hoy, 15) }).where(eq(studentPackage.id, pkg));
      await db.insert(creditMovement).values({ packageId: pkg, studentId: sid, delta: -2, reason: 'ajuste', actorKind: 'sistema', note: 'Escena de la compra: clases ya tomadas', createdAt: m(-60 * 24) });
    }
  }

  // 9. Las compras, en el orden de su hora (cada servicio con su `now`).
  // R−100: «cerrada»: su venta vence a los 60 minutos y el reloj de pagos la cierra a las R−37 (consulta, cancela su cobro).
  // Va primero: esa vuelta del reloj no debe encontrar las demás.
  {
    const sid = await alumna('cerrada', ESCENA_COMPRA.cerrada);
    await comprar('cerrada', sid, '12', m(-100));
    await runPagosTick(db, m(-37));
  }
  // R−60: tres lugares que vencen por tiempo a las R−40 y se cierran a las R−37 (pasada la gracia de 2 minutos).
  const sReservar = await alumna('pagadaReservar', ESCENA_COMPRA.pagadaReservar);
  const sElegir = await alumna('pagadaElegirOtra', ESCENA_COMPRA.pagadaElegirOtra);
  const sTomar = await alumna('pagadaTomarMiLugar', ESCENA_COMPRA.pagadaTomarMiLugar);
  await llenar(llena, 1, m(-65));
  const rellenasLlena2 = await llenar(llena2, 1, m(-65));
  const vReservar = await comprar('pagadaReservar', sReservar, '12', m(-60), { clase, reformerId: await libreEn(clase) });
  const vElegir = await comprar('pagadaElegirOtra', sElegir, '12', m(-60), { clase: llena, reformerId: await libreEn(llena, null) });
  const vTomar = await comprar('pagadaTomarMiLugar', sTomar, '12', m(-60), { clase: llena2, reformerId: await libreEn(llena2, null) });
  for (const [s, v] of [[sReservar, vReservar], [sElegir, vElegir], [sTomar, vTomar]] as const) await revisar(s, v, m(-37));
  // `llena2` se llena otra vez (una de relleno toma el lugar que se soltó).
  rellenasLlena2.push(...(await llenar(llena2, 0, m(-36))));
  // R−35: «perdió el lugar» aparta el último lugar de `llena` (vence a las R−15).
  const sPerdio = await alumna('pagadaPerdioLugar', ESCENA_COMPRA.pagadaPerdioLugar);
  const vPerdio = await comprar('pagadaPerdioLugar', sPerdio, '12', m(-35), { clase: llena, reformerId: await libreEn(llena, null) });
  // R−20: las tres de R−60 pagan tarde (después de que su lugar se cerró, antes de que venza su venta): solo el paquete.
  for (const v of [vReservar, vElegir, vTomar]) await accion(v, 'pagar', m(-20));
  // «Por pagar, perdió el lugar» aparta en `clase` (otro que el 3) a las R−23 (vence a las R−3).
  const sPorPagarPerdio = await alumna('porPagarPerdioTiempo', ESCENA_COMPRA.porPagarPerdioTiempo);
  const vPorPagarPerdio = await comprar('porPagarPerdioTiempo', sPorPagarPerdio, '12', m(-23), { clase, reformerId: await libreEn(clase, null) });
  // R−12: el lugar de «perdió el lugar» se cierra por tiempo; R−11, una de relleno toma el de `llena`.
  await revisar(sPerdio, vPerdio, m(-12));
  await llenar(llena, 0, m(-11));
  // «Perdió el lugar»: pagó a las R−16 (con su lugar todavía apartado) y el aviso llega a las R−10, con `llena` ya llena.
  await accion(vPerdio, 'pagar', m(-16), m(-10));
  // «Tomar mi lugar»: se anota en la lista de `llena2` (ya tiene sus 12 clases) y una de relleno cancela: la oferta es suya.
  await joinWaitlist(db, { kind: 'alumna', id: sTomar }, { studentId: sTomar, classId: llena2.id }, m(-5));
  const deRelleno = rellenasLlena2[0];
  await cancelBooking(db, equipo, { studentId: deRelleno.studentId, bookingId: deRelleno.bookingId }, m(-3));
  const ofertas = await db.select({ id: waitlistEntry.id }).from(waitlistEntry).where(and(eq(waitlistEntry.studentId, sTomar), eq(waitlistEntry.status, 'ofrecida')));
  if (ofertas.length !== 1) throw new Error('Escena de la compra: a «tomar mi lugar» no le llegó la oferta de la lista de espera.');
  // R: el lugar de «por pagar, perdió el lugar» se cierra por tiempo (venció a las R−3, la gracia acabó a las R−1).
  await revisar(sPorPagarPerdio, vPorPagarPerdio, ahora);

  // R−8 a R: las que siguen abiertas y las pagadas.
  {
    const sid = await alumna('porPagarConLugar', ESCENA_COMPRA.porPagarConLugar);
    await comprar('porPagarConLugar', sid, '12', ahora, { clase, reformerId: tres.id });
  }
  for (const clave of ['porPagarSinLugar', 'irAPagar'] as const) {
    const sid = await alumna(clave, ESCENA_COMPRA[clave]);
    const v = await comprar(clave, sid, '12', ahora);
    if (clave === 'irAPagar') await marcarSimuladoRedirigido(db, (await ultimoPago(v)).providerRef!);
  }
  {
    const sid = await alumna('confirmando', ESCENA_COMPRA.confirmando);
    const v = await comprar('confirmando', sid, '12', m(-2));
    await accion(v, 'en_proceso', m(-1));
  }
  {
    // La pasarela no responde al abrir el cobro: el pago se queda sin referencia («No se abrió el pago»).
    const sid = await alumna('sinAbrir', ESCENA_COMPRA.sinAbrir);
    const real = conductorParaCobrar(db);
    if (!real) throw new Error('Escena de la compra: no hay conductor para cobrar.');
    const lento: Conductor = { ...real, crearCobro: async () => { throw new PasarelaLentaError(8000); } };
    await comprar('sinAbrir', sid, '12', m(-1), undefined, lento);
  }
  for (const motivo of MOTIVOS) {
    const clave = `noPaso${motivo[0].toUpperCase()}${motivo.slice(1)}` as keyof typeof ESCENA_COMPRA;
    const sid = await alumna(clave, ESCENA_COMPRA[clave] as Cuenta);
    const v = await comprar(clave, sid, '12', m(-3));
    await accion(v, 'rechazar_intento', m(-2), m(-2), motivo);
  }
  {
    const sid = await alumna('muchosIntentos', ESCENA_COMPRA.muchosIntentos);
    const v = await comprar('muchosIntentos', sid, '12', m(-8));
    for (let i = 0; i < 5; i++) await accion(v, 'rechazar_intento', m(-7 + i), m(-7 + i), 'fondos');
  }
  {
    const sid = await alumna('pagadaSinClase', ESCENA_COMPRA.pagadaSinClase);
    const v = await comprar('pagadaSinClase', sid, '12', m(-3));
    await accion(v, 'pagar', m(-2));
  }
  {
    const sid = await alumna('pagadaConReserva', ESCENA_COMPRA.pagadaConReserva);
    const v = await comprar('pagadaConReserva', sid, '12', m(-3), { clase: clase2, reformerId: await libreEn(clase2) });
    await accion(v, 'pagar', m(-2));
  }
  {
    // Anulada: pagada y anulada por el estudio (3c): la venta, su paquete y su recibo.
    const sid = await alumna('anulada', ESCENA_COMPRA.anulada);
    const v = await comprar('anulada', sid, '12', m(-4));
    await accion(v, 'pagar', m(-3));
    await inBookingTx(db, async (tx) => {
      await tx.update(sale).set({ status: 'anulada', voidedAt: m(-2), voidedBy: 'gerencia', voidKind: 'anulada', voidNote: 'Se cobró por error' }).where(eq(sale.id, v));
      const [l] = await tx.select({ packageId: saleLine.packageId }).from(saleLine).where(eq(saleLine.saleId, v));
      if (l?.packageId) await tx.update(studentPackage).set({ voidedAt: m(-2), voidedBy: 'gerencia', voidReason: 'Venta anulada' }).where(eq(studentPackage.id, l.packageId));
      const [r] = await tx.select({ id: receipt.id }).from(receipt).where(and(eq(receipt.saleId, v), eq(receipt.status, 'vigente')));
      if (r) await cancelarReciboTx(tx, r.id);
    });
  }
  {
    // Sin entregar: la clase muestra pagada en línea cuando ya la había tomado. `empezarCompra` no deja empezar la muestra
    // (`muestra_en_estudio`): la venta se escribe como la dejaría, y el pago va por el camino de verdad (pago pendiente,
    // cobro del simulado, su aviso firmado, la entrega que anota el detalle).
    const sid = await alumna('sinEntregar', ESCENA_COMPRA.sinEntregar);
    await grantPackage(db, sistema, { studentId: sid, typeKey: 'muestra', startsOn: addDays(hoy, -40) }, m(-60 * 24 * 40));
    const t = tipo('muestra');
    const saleId = randomUUID();
    // La venta y su renglón en una transacción: la base revisa al confirmar que la venta tenga renglones.
    await db.transaction(async (tx) => {
      await tx.insert(sale).values({ id: saleId, studentId: sid, buyerName: null, channel: 'en_linea', status: 'abierta', listTotalCents: t.priceCents, discountCents: 0, totalCents: t.priceCents, cortesia: false, expiresAt: m(MINUTOS_COBRO - 3), createdBy: null, createdAt: m(-3), closedAt: null, migrated: false, classId: null, reformerId: null, termsVersion: TERMS_VERSION });
      await tx.insert(saleLine).values({ saleId, position: 1, kind: 'paquete', packageTypeId: t.id, name: t.name, classes: t.classes, validityDays: t.validityDays, isTrial: true, listPriceCents: t.priceCents, discountCents: 0, totalCents: t.priceCents, cortesia: false });
    });
    const { paymentId } = await inBookingTx(db, (tx) => nuevoPagoPendienteTx(tx, { saleId, method: 'en_linea', proveedor: 'simulado' }, m(-3)));
    await pedirCobro(db, paymentId, m(-3), { volverA: direccionDeCompra(saleId) });
    await accion(saleId, 'pagar', m(-2));
    anotar('sinEntregar', saleId);
  }

  // 10. Las e2e: cuentas limpias (una compra cada una), salvo la de «Ir a pagar», que ya trae su compra abierta.
  for (const p of PROYECTOS) {
    for (const k of ['e2ePagar', 'e2eRechazo', 'e2eVencer', 'e2eLlena', 'e2eReservar', 'e2eAjeno'] as const) await alumna(`${k}-${p}`, ESCENA_COMPRA[k](p));
    const sid = await alumna(`e2eRedirigido-${p}`, ESCENA_COMPRA.e2eRedirigido(p));
    const v = await comprar(`e2eRedirigido-${p}`, sid, '12', ahora);
    await marcarSimuladoRedirigido(db, (await ultimoPago(v)).providerRef!);
  }

  // Las reservas de la escena no deben quedar en `clase` con el reformer 3: es el de «por pagar con lugar».
  const enTres = await db.select({ id: booking.id }).from(booking).where(and(eq(booking.classId, clase.id), eq(booking.reformerId, tres.id), inArray(booking.status, ['reservada', 'tomada'])));
  if (enTres.length) throw new Error('Escena de la compra: el reformer 3 de la clase de la escena quedó reservado.');

  const iso = (c: Clase) => ({ id: c.id, startsAt: c.startsAt.toISOString() });
  return {
    clases: { clase: iso(clase), clase2: iso(clase2), llena: iso(llena), llena2: iso(llena2), claseVence: iso(claseVence), cerro: cerro ? iso(cerro) : null },
    cuentas,
    sinSembrar,
  };
}
