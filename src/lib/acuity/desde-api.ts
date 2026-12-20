import { addDays, isRealDate, studioDate, studioTime } from '@/lib/booking/time';
import { ErrorAcuity } from './errores';
import { ENCABEZADOS } from './formato';

/**
 * Camino A (spec §4): saca los datos de Acuity por su API, solo lectura, y los deja en las filas del formato propio
 * (§4.1, con `exportado_el` de R1). Las formas de las respuestas son las de la referencia pública del API
 * (developers.acuityscheduling.com); lo que la referencia no documenta se marca «a confirmar con el export real».
 */
export type ClienteAcuity = { get(path: string, query: Record<string, string>): Promise<unknown> };

type Fila<K extends keyof typeof ENCABEZADOS> = Record<(typeof ENCABEZADOS)[K][number], string>;
export type FilaClienta = Fila<'clientas'>;
export type FilaPaquete = Fila<'paquetes'>;
export type FilaReserva = Fila<'reservas'>;

export type OpcionesSacar = {
  /** Nombres de los tipos de cita de Acuity que son clase de grupo ([ABIERTO-6]); solo esos suman a `restantes`. */
  tiposGrupo: string[];
  /** La hora en que empezó la extracción, ISO con zona: va igual en todas las filas de paquetes y reservas (R1). */
  exportadoEl: string;
  /**
   * Productos de Acuity que son ilimitados. La referencia del API no dice cómo marca un paquete ilimitado, así que
   * se nombran a mano (a confirmar con el export real).
   */
  ilimitados?: string[];
};

export type Sacado = {
  clientas: FilaClienta[];
  paquetes: FilaPaquete[];
  reservas: FilaReserva[];
  /** Lo que hay que revisar a mano (saldo en tipos que no son de grupo, datos que faltan). Va a `avisos.txt`. */
  avisos: string[];
  /** Las respuestas tal cual, para `crudo/`. */
  crudo: Record<string, unknown>;
};

type TipoCita = { id: number; name: string };
type Producto = { id: number; name: string };
type Certificado = {
  certificate: string; productID: number | null; orderID: number | null; appointmentTypeIDs?: number[] | null;
  remainingCounts: Record<string, number> | null; type?: string; expiration: string | null; name?: string | null;
  email?: string | null;
};
type Orden = { time?: string | null };
type Cita = {
  id: number; firstName?: string; lastName?: string; phone?: string; email?: string; datetime: string;
  datetimeCreated?: string; dateCreated?: string; type: string; calendar?: string; certificate?: string | null;
  paid?: string; amountPaid?: string; canceled?: boolean | string;
};

/** «350.00», «350.5», «1,350.00» o «0» → centavos, partiendo el texto (nunca con flotantes). Vacío → 0. */
export function centavosDeTexto(monto: string): number {
  const t = monto.trim().replaceAll(',', '');
  if (t === '') return 0;
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(t);
  if (!m) throw new ErrorAcuity([`El monto pagado no se entiende: «${monto}»`]);
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}

/** `2016-02-02T20:31:53-0600` → `2016-02-02T20:31:53-06:00` (ISO con ±HH:MM). null si no es fecha y hora con zona. */
export function horaIso(v: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?)(Z|([+-]\d{2}):?(\d{2}))$/.exec(v.trim());
  if (!m || !isRealDate(m[1].slice(0, 10))) return null;
  const iso = m[2] === 'Z' ? `${m[1]}Z` : `${m[1]}${m[3]}:${m[4]}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

/** La hora de ahora como ISO de Cancún (`…-05:00`), para `exportado_el`. */
export function instanteDeCancun(d: Date): string {
  return `${studioDate(d)}T${studioTime(d)}:${String(d.getUTCSeconds()).padStart(2, '0')}-05:00`;
}

const MESES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/** «February 2, 2016» → 2016-02-02, o null. */
function diaEnIngles(v: string): string | null {
  const m = /^([A-Za-z]+) (\d{1,2}), (\d{4})$/.exec(v.trim());
  const mes = m ? MESES.indexOf(m[1].toLowerCase()) : -1;
  if (!m || mes < 0) return null;
  const dia = `${m[3]}-${String(mes + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  return isRealDate(dia) ? dia : null;
}

/** `expiration` sin formato documentado: día suelto o fecha y hora con zona, llevada a Cancún. */
function diaDeCancun(v: string | null | undefined): string | null | undefined {
  if (v == null || v === '') return null;
  if (isRealDate(v.trim())) return v.trim();
  const iso = horaIso(v);
  return iso ? studioDate(new Date(iso)) : undefined;
}

/** Acuity contestó 404: lo que se pidió no existe. */
export class NoEncontradoAcuity extends ErrorAcuity {
  constructor(path: string) {
    super([`Acuity no encontró ${path}.`]);
    this.name = 'NoEncontradoAcuity';
  }
}

function lista<T>(v: unknown, que: string): T[] {
  if (!Array.isArray(v)) throw new ErrorAcuity([`Acuity no devolvió una lista en ${que}.`]);
  return v as T[];
}

/** Las citas se piden una semana a la vez: `max` no tiene tope documentado. */
const MAX_POR_SEMANA = 1000;

export async function sacarDelApi(cliente: ClienteAcuity, corte: string, hasta: string, opciones: OpcionesSacar): Promise<Sacado> {
  const errores: string[] = [];
  const avisos: string[] = [];
  if (!isRealDate(corte) || !isRealDate(hasta) || hasta < corte) {
    throw new ErrorAcuity([`El corte y el último día deben ser días AAAA-MM-DD, el último después del corte (${corte}, ${hasta}).`]);
  }
  if (opciones.tiposGrupo.length === 0) throw new ErrorAcuity(['Falta la lista de tipos de clase de grupo (--tipos-grupo).']);

  const tiposCrudo = await cliente.get('/appointment-types', {});
  const productosCrudo = await cliente.get('/products', {});
  const certificadosCrudo = await cliente.get('/certificates', {});
  const tipos = lista<TipoCita>(tiposCrudo, '/appointment-types');
  const productos = lista<Producto>(productosCrudo, '/products');
  const certificados = lista<Certificado>(certificadosCrudo, '/certificates');

  const nombreTipo = new Map(tipos.map((t) => [String(t.id), t.name]));
  const nombres = new Set(tipos.map((t) => t.name));
  for (const t of opciones.tiposGrupo) {
    if (!nombres.has(t)) errores.push(`El tipo de grupo «${t}» no existe en Acuity; los tipos son: ${[...nombres].join(', ')}`);
  }
  if (errores.length > 0) throw new ErrorAcuity(errores);
  const deGrupo = new Set(opciones.tiposGrupo);
  const nombreProducto = new Map(productos.map((p) => [p.id, p.name]));
  const ilimitados = new Set(opciones.ilimitados ?? []);
  const productosPorNombre = new Set(productos.map((p) => p.name));
  for (const p of ilimitados) {
    if (!productosPorNombre.has(p)) errores.push(`El producto ilimitado «${p}» no existe en Acuity; los productos son: ${[...productosPorNombre].join(', ')}`);
  }
  if (errores.length > 0) throw new ErrorAcuity(errores);

  // comprado_el: la hora del pedido de cada código. La referencia de /orders solo documenta `max`, así que se pide
  // cada pedido por su id.
  const ordenes: Record<string, unknown> = {};
  const idsPedidos = [...new Set(certificados.map((c) => c.orderID).filter((id): id is number => id != null))];
  const perdidos: number[] = [];
  for (const id of idsPedidos) {
    try {
      ordenes[id] = await cliente.get(`/orders/${id}`, {});
    } catch (e) {
      if (!(e instanceof NoEncontradoAcuity)) throw e;
      perdidos.push(id);
    }
  }
  if (perdidos.length > 0 && perdidos.length === idsPedidos.length) {
    throw new ErrorAcuity([`Ningún pedido se encontró (${perdidos.length}): la ruta /orders/{id} no existe o no responde.`]);
  }
  for (const id of perdidos) {
    const codigos = certificados.filter((c) => c.orderID === id).map((c) => c.certificate);
    avisos.push(`El pedido ${id} no existe en Acuity (${codigos.length === 1 ? 'código' : 'códigos'} ${codigos.join(', ')}): va sin fecha de compra.`);
  }

  const paquetes: FilaPaquete[] = certificados.map((c) => {
    const producto = (c.productID != null && nombreProducto.get(c.productID)) || '';
    if (!producto) avisos.push(`El código ${c.certificate} no trae un producto conocido (productID ${c.productID ?? 'vacío'}).`);
    const rc: unknown = c.remainingCounts;
    const esObjeto = typeof rc === 'object' && rc !== null && !Array.isArray(rc);
    const vacio = rc == null || (Array.isArray(rc) && rc.length === 0) || (esObjeto && Object.keys(rc).length === 0);
    if (!vacio && !esObjeto) {
      errores.push(`El código ${c.certificate} trae los saldos en una forma que no se entiende: «${JSON.stringify(rc)}»`);
    }
    const conteos = esObjeto ? Object.entries(rc as Record<string, number>) : [];
    const ids = new Set([...(c.appointmentTypeIDs ?? []).map(String), ...conteos.map(([id]) => id)]);
    const grupo = [...ids].map((id) => nombreTipo.get(id) ?? `tipo ${id}`).filter((n) => deGrupo.has(n));
    let suma = 0;
    let tiposConSaldo = 0;
    for (const [id, n] of conteos) {
      if (!Number.isInteger(n) || n < 0) {
        errores.push(`El código ${c.certificate} trae un saldo que no es un número entero en el tipo ${id}: «${String(n)}»`);
        continue;
      }
      const nombre = nombreTipo.get(id) ?? `tipo ${id}`;
      if (deGrupo.has(nombre)) {
        suma += n;
        if (n > 0) tiposConSaldo++;
      }
      else if (n > 0) avisos.push(`El código ${c.certificate} tiene ${n} en «${nombre}», que no es de grupo: no se sumó.`);
    }
    if (c.type === 'minutes' || (vacio && !ilimitados.has(producto))) {
      avisos.push(`El código ${c.certificate} no trae clases contadas (tipo ${c.type ?? 'vacío'}): revisar su saldo a mano.`);
    }
    if (tiposConSaldo > 1) {
      avisos.push(`El código ${c.certificate} tiene saldo en ${tiposConSaldo} tipos de grupo y se sumaron (${suma}): si es la misma bolsa, cuadrar contra la pantalla de Acuity en el ensayo.`);
    }
    const vence = diaDeCancun(c.expiration);
    if (vence === undefined) errores.push(`El código ${c.certificate} trae un vencimiento que no se entiende: «${c.expiration}»`);
    const hora = c.orderID != null ? (ordenes[c.orderID] as Orden | undefined)?.time : null;
    const comprado = !hora ? '' : horaIso(hora) ? (diaDeCancun(hora) ?? '') : (/^(\d{4}-\d{2}-\d{2})/.exec(hora)?.[1] ?? '');
    if (hora && !isRealDate(comprado)) errores.push(`El pedido del código ${c.certificate} trae una fecha que no se entiende: «${hora}»`);
    return {
      codigo: c.certificate, correo: (c.email ?? '').trim(), nombre_de_quien: (c.name ?? '').trim(),
      producto: producto || `producto ${c.productID ?? 'sin id'}`,
      restantes: ilimitados.has(producto) ? 'ilimitado' : String(suma),
      vence_el: vence ?? '', comprado_el: comprado, tipos: grupo.join('|'), exportado_el: opciones.exportadoEl,
    };
  });

  const citas: Cita[] = [];
  const vistas = new Set<number>();
  for (let desde = corte; desde <= hasta; desde = addDays(desde, 7)) {
    const fin = addDays(desde, 6) < hasta ? addDays(desde, 6) : hasta;
    const semana = lista<Cita>(
      await cliente.get('/appointments', { minDate: desde, maxDate: fin, showall: 'true', max: String(MAX_POR_SEMANA) }),
      `/appointments (${desde} a ${fin})`,
    );
    if (semana.length >= MAX_POR_SEMANA) errores.push(`La semana del ${desde} trae ${semana.length} citas o más: puede venir cortada.`);
    for (const c of semana) {
      if (vistas.has(c.id)) continue;
      vistas.add(c.id);
      citas.push(c);
    }
  }

  const codigos = new Set(certificados.map((c) => c.certificate));
  const reservas: FilaReserva[] = citas.map((c) => {
    const inicio = horaIso(c.datetime);
    if (!inicio) errores.push(`La cita ${c.id} trae una hora que no se entiende: «${c.datetime}»`);
    let reservada = c.datetimeCreated ? horaIso(c.datetimeCreated) : null;
    if (!reservada) {
      const dia = diaEnIngles(c.dateCreated ?? '');
      if (dia) {
        reservada = `${dia}T00:00:00-05:00`;
        avisos.push(`La cita ${c.id} no trae la hora en que se reservó: va solo el día (${dia}).`);
      } else errores.push(`La cita ${c.id} no trae cuándo se reservó (${c.datetimeCreated ?? c.dateCreated ?? 'vacío'}).`);
    }
    let centavos = 0;
    try {
      centavos = centavosDeTexto(c.amountPaid ?? '');
    } catch (e) {
      errores.push(`La cita ${c.id}: ${(e as ErrorAcuity).lista.join(' ')}`);
    }
    const cancelada = c.canceled === true || c.canceled === 'true' ? true : c.canceled === false || c.canceled === 'false' ? false : null;
    if (cancelada === null) errores.push(`La cita ${c.id} no dice si está cancelada (canceled: ${JSON.stringify(c.canceled ?? null)}).`);
    if (c.certificate && !codigos.has(c.certificate)) {
      avisos.push(`La cita ${c.id} usa el código ${c.certificate}, que no vino en la lista de códigos de Acuity.`);
    }
    const d = inicio ? new Date(inicio) : null;
    return {
      id_acuity: String(c.id), correo: (c.email ?? '').trim(), nombre: (c.firstName ?? '').trim(),
      apellido: (c.lastName ?? '').trim(), telefono: (c.phone ?? '').trim(),
      inicio: d ? `${studioDate(d)} ${studioTime(d)}` : '', tipo: c.type, coach: c.calendar ?? '',
      codigo: c.certificate ?? '', pagada: c.paid === 'yes' ? 'si' : 'no', pagado_en_linea: String(centavos),
      reservada_el: reservada ?? '', cancelada: cancelada === true ? 'si' : 'no',
      exportado_el: opciones.exportadoEl,
    };
  });
  if (errores.length > 0) throw new ErrorAcuity(errores);

  // clientas: el API no documenta el correo en /clients; salen de las citas y de los códigos, una por correo.
  const clientas: FilaClienta[] = [];
  const yaEsta = new Set<string>();
  const sumar = (f: FilaClienta) => {
    const llave = f.correo ? f.correo.toLowerCase() : `${f.nombre}|${f.apellido}|${f.telefono}`;
    if (yaEsta.has(llave)) return;
    yaEsta.add(llave);
    clientas.push(f);
  };
  for (const r of reservas) sumar({ correo: r.correo, nombre: r.nombre, apellido: r.apellido, telefono: r.telefono });
  for (const p of paquetes) if (p.correo) sumar({ correo: p.correo, nombre: p.nombre_de_quien, apellido: '', telefono: '' });

  return {
    clientas, paquetes, reservas, avisos,
    crudo: { 'appointment-types': tiposCrudo, products: productosCrudo, certificates: certificadosCrudo, orders: ordenes, appointments: citas },
  };
}

/** El último día por omisión: el corte más 365 días (R1). */
export const hastaPorOmision = (corte: string) => addDays(corte, 365);

type OpcionesCliente = {
  userId: string;
  apiKey: string;
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  esperar?: (ms: number) => Promise<void>;
  ahora?: () => number;
};

const BASE = 'https://acuityscheduling.com/api/v1';
const ENTRE_CONSULTAS_MS = 200; // a lo más 5 por segundo (el API permite 10)

/** Cliente real: solo GET, con Basic, a lo más 5 consultas por segundo y un reintento con espera tras un 429. */
export function crearClienteAcuity(o: OpcionesCliente): ClienteAcuity {
  const pedir = o.fetch ?? ((url, init) => fetch(url, init));
  const esperar = o.esperar ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
  const ahora = o.ahora ?? Date.now;
  const auth = `Basic ${Buffer.from(`${o.userId}:${o.apiKey}`).toString('base64')}`;
  let ultima: number | null = null;

  async function una(url: string): Promise<Response> {
    if (ultima !== null) {
      const falta = ultima + ENTRE_CONSULTAS_MS - ahora();
      if (falta > 0) await esperar(falta);
    }
    ultima = ahora();
    return pedir(url, { method: 'GET', headers: { Authorization: auth, Accept: 'application/json' } });
  }

  return {
    async get(path, query) {
      const qs = new URLSearchParams(query).toString();
      const url = `${BASE}${path}${qs ? `?${qs}` : ''}`;
      let r = await una(url);
      if (r.status === 429) {
        const seg = Number(r.headers.get('retry-after'));
        await esperar(Number.isFinite(seg) && seg > 0 ? seg * 1000 : 2000);
        r = await una(url);
      }
      if (r.status === 429) throw new ErrorAcuity([`Acuity pidió esperar dos veces seguidas (${path}): intenta más tarde.`]);
      if (r.status === 404) throw new NoEncontradoAcuity(path);
      if (!r.ok) throw new ErrorAcuity([`Acuity contestó ${r.status} en ${path}.`]);
      return r.json();
    },
  };
}
