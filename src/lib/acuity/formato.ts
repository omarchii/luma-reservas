import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { isRealDate } from '@/lib/booking/time';
import { leerCsv, type CsvLeido } from './csv';
import { ErrorAcuity } from './errores';

/**
 * El formato propio del importador (spec §4.1, con las correcciones de la §16): cinco CSV en UTF-8 con encabezado.
 * `paquetes.csv` y `reservas.csv` llevan además `exportado_el`, la hora del export, que debe ser la misma en los dos
 * (R1). Las horas son de Cancún.
 */
export const ARCHIVOS = {
  clientas: 'clientas.csv',
  paquetes: 'paquetes.csv',
  reservas: 'reservas.csv',
  mapa: 'mapa-paquetes.csv',
  decisiones: 'decisiones.csv',
} as const;
export type Archivo = keyof typeof ARCHIVOS;

export const ENCABEZADOS = {
  clientas: ['correo', 'nombre', 'apellido', 'telefono'],
  paquetes: ['codigo', 'correo', 'nombre_de_quien', 'producto', 'restantes', 'vence_el', 'comprado_el', 'tipos', 'exportado_el'],
  reservas: [
    'id_acuity', 'correo', 'nombre', 'apellido', 'telefono', 'inicio', 'tipo', 'coach', 'codigo', 'pagada',
    'pagado_en_linea', 'reservada_el', 'cancelada', 'exportado_el',
  ],
  mapa: ['producto', 'tipo_luma', 'nombre_en_luma'],
  decisiones: ['caso', 'clave', 'decision', 'dato'],
} as const satisfies Record<Archivo, readonly string[]>;

export type Clienta = { correo: string; nombre: string; apellido: string; telefono: string; fila: number };
export type PaqueteAcuity = {
  codigo: string; correo: string; nombreDeQuien: string; producto: string;
  restantes: number | 'ilimitado'; venceEl: string | null; compradoEl: string | null; tipos: string[]; fila: number;
};
export type ReservaAcuity = {
  idAcuity: string; correo: string; nombre: string; apellido: string; telefono: string;
  fecha: string; hora: string; // de `inicio`, hora de Cancún
  tipo: string; coach: string; codigo: string; pagada: boolean; pagadoEnLineaCents: number;
  reservadaEl: string; cancelada: boolean; fila: number;
};
/**
 * `mapa-paquetes.csv` tiene tres columnas (spec §4.1). Con `tipo_luma = no_se_trae`, la tercera (`nombre_en_luma`)
 * es el motivo por el que no se trae: va a `motivo`, y `nombreEnLuma` queda vacío. Con un tipo de LÜMA, `motivo` es ''.
 */
export type MapaPaquete = { producto: string; tipoLuma: string | 'no_se_trae'; nombreEnLuma: string; motivo: string };
export type Decision =
  | { caso: 'correo'; clave: string; correo: string } // clave: un código de paquetes.csv o un id_acuity (R10)
  | { caso: 'par'; clave: string; decision: 'juntar' | 'separadas'; queda: string | null } // clave: "correoA|correoB" en orden
  | { caso: 'hora'; weekday: number; de: string; a: string } // 0 = lunes
  | { caso: 'cuenta_existente'; correo: string; decision: 'no_traer' } // R12: no hay «usar»
  | { caso: 'codigo'; clave: string; decision: 'de_quien_reserva' | 'de_quien_compro'; correo: string | null } // R2
  | { caso: 'tipo_grupo'; tipo: string }; // R7
/** Lo que impide la corrida real hasta que se decida (el seco sí corre y lo lista). Lo usan T4, T5 y T7. */
export type Pendiente = {
  tipo: 'sin_correo' | 'par' | 'cuenta_desactivada' | 'producto_sin_mapa' | 'codigo' | 'correo_en_mayusculas' | 'ya_importado' | 'lista_de_espera';
  clave: string;
  detalle: string;
};
export type DatosAcuity = {
  clientas: Clienta[]; paquetes: PaqueteAcuity[]; reservas: ReservaAcuity[];
  mapa: MapaPaquete[]; decisiones: Decision[];
  /** La hora del export (`exportado_el`), la misma en paquetes y reservas (R1); null si los dos vienen sin filas. */
  exportadoEl: string | null;
};

/** Lunes a domingo → 0…6, como `weekdayOf`. */
const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const INSTANTE = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,3})?)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/;
const CORREO = /^[^\s@|,]+@[^\s@|,]+\.[^\s@|,]+$/;
const EJEMPLO_ISO = '2026-12-29T22:00:00-05:00';
const CASOS = ['correo', 'par', 'hora', 'cuenta_existente', 'codigo', 'tipo_grupo'];

function falla(ctx: z.RefinementCtx, message: string): never {
  ctx.addIssue({ code: 'custom', message });
  return z.NEVER;
}

const esInstante = (v: string) => {
  const m = INSTANTE.exec(v);
  return m !== null && isRealDate(m[1]) && !Number.isNaN(Date.parse(v));
};
const sinAcentos = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const texto = z.string();
const lleno = (col: string) => z.string().transform((v, ctx) => (v === '' ? falla(ctx, `«${col}» va vacío`) : v));
const diaOVacio = (col: string) =>
  z.string().transform((v, ctx) => (v === '' ? null : isRealDate(v) ? v : falla(ctx, `«${col}» no es un día (${v})`)));
const siNo = (col: string) =>
  z.string().transform((v, ctx) => {
    const x = v.toLowerCase();
    return x === 'si' ? true : x === 'no' ? false : falla(ctx, `«${col}» debe ser si o no (${v})`);
  });
/** Vacío pasa (el plan lo deja pendiente); con algo, debe ser un correo: con uno roto se crearía una cuenta a la que ella no puede entrar. */
const correoOVacio = z.string().transform((v, ctx) => (v === '' || CORREO.test(v) ? v : falla(ctx, `«correo» no es un correo (${v})`)));
/**
 * El código de Acuity, sin «:»: el importador nombra sus propias claves con «:» (`suelta:<id>` para la clase suelta, que
 * vive en la misma lista que los códigos), y un código real así chocaría con una de ellas.
 */
const codigo = (puedeIrVacio: boolean) =>
  z.string().transform((v, ctx) =>
    v === '' && !puedeIrVacio
      ? falla(ctx, '«codigo» va vacío')
      : v.includes(':')
        ? falla(ctx, `«codigo» lleva «:» (${v}): el importador usa «:» en sus claves (como suelta:<id> para la clase suelta); cámbialo igual en paquetes.csv, reservas.csv y decisiones.csv`)
        : v,
  );
const instante = (col: string) =>
  z.string().transform((v, ctx) => (esInstante(v) ? v : falla(ctx, `«${col}» debe ser fecha y hora ISO, como ${EJEMPLO_ISO} (${v})`)));

const esquemaClienta = z.object({ correo: correoOVacio, nombre: texto, apellido: texto, telefono: texto });

const esquemaPaquete = z.object({
  codigo: codigo(false),
  correo: correoOVacio,
  nombre_de_quien: texto,
  producto: lleno('producto'),
  restantes: z.string().transform((v, ctx) =>
    v.toLowerCase() === 'ilimitado' ? ('ilimitado' as const) : /^\d+$/.test(v) ? Number(v) : falla(ctx, `«restantes» debe ser un número o ilimitado (${v})`),
  ),
  vence_el: diaOVacio('vence_el'),
  comprado_el: diaOVacio('comprado_el'),
  tipos: z.string().transform((v) => v.split('|').map((s) => s.trim()).filter(Boolean)),
  exportado_el: instante('exportado_el'),
});

const esquemaReserva = z.object({
  id_acuity: lleno('id_acuity'),
  correo: correoOVacio,
  nombre: texto,
  apellido: texto,
  telefono: texto,
  inicio: z.string().transform((v, ctx) => {
    const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})$/.exec(v);
    return m && isRealDate(m[1]) && HORA.test(m[2]) ? { fecha: m[1], hora: m[2] } : falla(ctx, `«inicio» debe ser AAAA-MM-DD HH:mm (${v})`);
  }),
  tipo: lleno('tipo'),
  coach: texto,
  codigo: codigo(true),
  pagada: siNo('pagada'),
  pagado_en_linea: z.string().transform((v, ctx) =>
    /^\d+$/.test(v) ? Number(v) : falla(ctx, `«pagado_en_linea» debe ser un número entero de centavos (${v})`),
  ),
  reservada_el: instante('reservada_el'),
  cancelada: siNo('cancelada'),
  exportado_el: instante('exportado_el'),
});

const esquemaMapa = z.object({
  producto: lleno('producto'),
  tipo_luma: z.string().transform((v, ctx) =>
    v === '' ? falla(ctx, '«tipo_luma» va vacío: escribe la key de su tipo en LÜMA o no_se_trae') : v.toLowerCase() === 'no_se_trae' ? 'no_se_trae' : v,
  ),
  nombre_en_luma: texto,
});

/** Contra qué se revisan las claves de `decisiones.csv`; null si ese archivo no se pudo leer (no se revisa). */
type Referencias = { codigosPaquetes: Set<string>; codigosReservas: Set<string>; ids: Set<string>; tipos: Set<string> } | null;

function esquemaDecision(refs: Referencias) {
  return z.object({ caso: texto, clave: texto, decision: texto, dato: texto }).transform((r, ctx): Decision => {
    const caso = r.caso.toLowerCase();
    const decision = r.decision.toLowerCase();
    let fallas = 0;
    const mal = (m: string) => {
      fallas++;
      ctx.addIssue({ code: 'custom', message: `caso=${caso}: ${m}` });
    };
    const correo = (v: string) => v.toLowerCase();
    let d: Decision | null = null;
    switch (caso) {
      case 'correo': {
        if (refs && !refs.codigosPaquetes.has(r.clave) && !refs.ids.has(r.clave)) {
          mal(`la clave debe ser un código de paquetes.csv o un id_acuity de reservas.csv (${r.clave})`);
        } else if (refs && refs.codigosPaquetes.has(r.clave) && refs.ids.has(r.clave)) {
          mal(`la clave ${r.clave} es a la vez un código de paquetes.csv y un id_acuity de reservas.csv: no se sabe a cuál va`);
        }
        if (!CORREO.test(r.dato)) mal(`el dato no es un correo (${r.dato})`);
        d = { caso, clave: r.clave, correo: correo(r.dato) };
        break;
      }
      case 'par': {
        const dos = r.clave.split('|').map((s) => correo(s.trim()));
        if (dos.length !== 2 || !dos.every((c) => CORREO.test(c)) || dos[0] === dos[1]) {
          mal(`la clave deben ser dos correos distintos separados por |, como «ana@ejemplo.mx|bea@ejemplo.mx» (${r.clave})`);
        }
        dos.sort();
        if (decision === 'juntar') {
          if (!dos.includes(correo(r.dato))) mal(`con juntar, el dato es uno de los dos correos (${r.dato})`);
          d = { caso, clave: dos.join('|'), decision, queda: correo(r.dato) };
        } else if (decision === 'separadas') {
          if (r.dato !== '') mal(`con separadas el dato va vacío (${r.dato})`);
          d = { caso, clave: dos.join('|'), decision, queda: null };
        } else mal(`la decisión debe ser juntar o separadas (${r.decision})`);
        break;
      }
      case 'hora': {
        const m = /^(\S+)\s+(\S+)$/.exec(r.clave);
        const weekday = m ? DIAS.indexOf(sinAcentos(m[1])) : -1;
        if (!m || weekday < 0 || !HORA.test(m[2])) {
          mal(`la clave debe ser un día de la semana y una hora HH:mm, como «lunes 07:00» (${r.clave})`);
        }
        if (!HORA.test(r.dato)) mal(`el dato debe ser una hora HH:mm (${r.dato})`);
        d = { caso, weekday, de: m?.[2] ?? '', a: r.dato };
        break;
      }
      case 'cuenta_existente': {
        if (!CORREO.test(r.clave)) mal(`la clave debe ser el correo de la cuenta (${r.clave})`);
        if (decision !== 'no_traer') mal(`solo se puede no_traer; para traerla, reactívala antes en el panel (${r.decision})`);
        d = { caso, correo: correo(r.clave), decision: 'no_traer' };
        break;
      }
      case 'codigo': {
        if (refs && !refs.codigosPaquetes.has(r.clave) && !refs.codigosReservas.has(r.clave)) {
          mal(`la clave no es un código de paquetes.csv ni de reservas.csv (${r.clave})`);
        }
        if (decision === 'de_quien_reserva') {
          if (r.dato !== '' && !CORREO.test(r.dato)) mal(`el dato no es un correo (${r.dato})`);
          d = { caso, clave: r.clave, decision, correo: r.dato === '' ? null : correo(r.dato) };
        } else if (decision === 'de_quien_compro') {
          if (r.dato !== '') mal(`con de_quien_compro el dato va vacío (${r.dato})`);
          d = { caso, clave: r.clave, decision, correo: null };
        } else mal(`la decisión debe ser de_quien_reserva o de_quien_compro (${r.decision})`);
        break;
      }
      case 'tipo_grupo': {
        if (r.clave === '') mal('la clave es el tipo de cita de Acuity y va vacía');
        else if (refs && refs.tipos.size > 0 && !refs.tipos.has(r.clave)) {
          mal(`la clave no es un tipo de las citas ni de los paquetes (${r.clave}); los tipos son: ${[...refs.tipos].join(', ')}`);
        }
        d = { caso, tipo: r.clave };
        break;
      }
      default:
        return falla(ctx, `el caso debe ser ${CASOS.slice(0, -1).join(', ')} o ${CASOS.at(-1)} (${r.caso})`);
    }
    return fallas > 0 || d === null ? z.NEVER : d;
  });
}

/** Para encontrar decisiones repetidas: la misma pregunta contestada dos veces. */
function llaveDecision(d: Decision): string {
  switch (d.caso) {
    case 'hora':
      return `hora ${DIAS[d.weekday]} ${d.de}`;
    case 'cuenta_existente':
      return `cuenta_existente ${d.correo}`;
    case 'tipo_grupo':
      return `tipo_grupo ${d.tipo}`;
    default:
      return `${d.caso} ${d.clave}`;
  }
}

const enLista = (xs: (string | number)[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);

/** «el código P-1 está en los renglones 2 y 3» por cada valor repetido, en el orden en que aparece. */
function repetidos(archivo: string, que: string, filas: { fila: number; clave: string }[]): string[] {
  const por = new Map<string, number[]>();
  for (const f of filas) por.set(f.clave, [...(por.get(f.clave) ?? []), f.fila]);
  return [...por].filter(([, fs]) => fs.length > 1).map(([clave, fs]) => `${archivo}: ${que} ${clave} está en los renglones ${enLista(fs)}`);
}

type Fila = CsvLeido['filas'][number];

/** Lee un archivo y revisa su encabezado. Devuelve sus filas (sin las vacías, valores sin espacios a los lados) o null. */
async function leerArchivo(carpeta: string, archivo: Archivo, errores: string[]): Promise<Fila[] | null> {
  const nombre = ARCHIVOS[archivo];
  let texto: string;
  try {
    texto = await readFile(path.join(carpeta, nombre), 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') {
      errores.push(`falta el archivo ${nombre}`);
      return null;
    }
    throw e;
  }
  let csv: CsvLeido;
  try {
    csv = leerCsv(texto);
  } catch (e) {
    if (!(e instanceof ErrorAcuity)) throw e;
    for (const m of e.lista) errores.push(m.startsWith('renglón') ? `${nombre}, ${m}` : `${nombre}: ${m}`);
    return null;
  }
  const esperado: readonly string[] = ENCABEZADOS[archivo];
  const faltan = esperado.filter((h) => !csv.encabezado.includes(h));
  const sobran = csv.encabezado.filter((h) => !esperado.includes(h));
  const dobles = [...new Set(csv.encabezado.filter((h, i) => csv.encabezado.indexOf(h) !== i))];
  if (faltan.length) errores.push(`${nombre}: faltan las columnas ${faltan.join(', ')}`);
  if (sobran.length) errores.push(`${nombre}: sobran las columnas ${sobran.join(', ')}`);
  if (dobles.length) errores.push(`${nombre}: vienen dos veces las columnas ${dobles.join(', ')}`);
  if (faltan.length || sobran.length || dobles.length) return null;
  return csv.filas
    .map((f) => ({ fila: f.fila, valores: Object.fromEntries(Object.entries(f.valores).map(([k, v]) => [k, v.trim()])) }))
    .filter((f) => Object.values(f.valores).some((v) => v !== ''));
}

/** Pasa cada fila por su esquema; junta los errores con archivo y renglón. */
function revisar<S extends z.ZodType>(archivo: Archivo, filas: Fila[], esquema: S, errores: string[]): { fila: number; dato: z.output<S> }[] {
  const buenas: { fila: number; dato: z.output<S> }[] = [];
  for (const f of filas) {
    const r = esquema.safeParse(f.valores);
    if (r.success) buenas.push({ fila: f.fila, dato: r.data });
    else for (const issue of r.error.issues) errores.push(`${ARCHIVOS[archivo]}, renglón ${f.fila}: ${issue.message}`);
  }
  return buenas;
}

/**
 * Lee los cinco archivos de `carpeta` y valida todo, de la primera fila a la última. Si algo falla (falta un archivo
 * o una columna, sobra otra, una fecha u hora no existen, un código o un `id_acuity` se repiten, la hora del export
 * no coincide, una decisión está mal escrita), lanza un solo `ErrorAcuity` con todos los errores. No revisa nada
 * contra la base (los tipos de LÜMA del mapa se revisan en el plan).
 */
export async function leerDatos(carpeta: string): Promise<DatosAcuity> {
  const errores: string[] = [];

  const filasClientas = await leerArchivo(carpeta, 'clientas', errores);
  const clientas: Clienta[] = revisar('clientas', filasClientas ?? [], esquemaClienta, errores).map(({ fila, dato }) => ({ ...dato, fila }));

  const filasPaquetes = await leerArchivo(carpeta, 'paquetes', errores);
  const paquetesLeidos = revisar('paquetes', filasPaquetes ?? [], esquemaPaquete, errores);
  const paquetes: PaqueteAcuity[] = paquetesLeidos.map(({ fila, dato: p }) => ({
    codigo: p.codigo, correo: p.correo, nombreDeQuien: p.nombre_de_quien, producto: p.producto, restantes: p.restantes,
    venceEl: p.vence_el, compradoEl: p.comprado_el, tipos: p.tipos, fila,
  }));
  if (filasPaquetes) {
    errores.push(...repetidos('paquetes.csv', 'el código', filasPaquetes.filter((f) => f.valores.codigo).map((f) => ({ fila: f.fila, clave: f.valores.codigo }))));
  }

  const filasReservas = await leerArchivo(carpeta, 'reservas', errores);
  const reservasLeidas = revisar('reservas', filasReservas ?? [], esquemaReserva, errores);
  const reservas: ReservaAcuity[] = reservasLeidas.map(({ fila, dato: r }) => ({
    idAcuity: r.id_acuity, correo: r.correo, nombre: r.nombre, apellido: r.apellido, telefono: r.telefono,
    fecha: r.inicio.fecha, hora: r.inicio.hora, tipo: r.tipo, coach: r.coach, codigo: r.codigo, pagada: r.pagada,
    pagadoEnLineaCents: r.pagado_en_linea, reservadaEl: r.reservada_el, cancelada: r.cancelada, fila,
  }));
  if (filasReservas) {
    errores.push(...repetidos('reservas.csv', 'el id_acuity', filasReservas.filter((f) => f.valores.id_acuity).map((f) => ({ fila: f.fila, clave: f.valores.id_acuity }))));
  }

  const filasMapa = await leerArchivo(carpeta, 'mapa', errores);
  const mapa: MapaPaquete[] = revisar('mapa', filasMapa ?? [], esquemaMapa, errores).map(({ dato: m }) =>
    m.tipo_luma === 'no_se_trae'
      ? { producto: m.producto, tipoLuma: 'no_se_trae', nombreEnLuma: '', motivo: m.nombre_en_luma }
      : { producto: m.producto, tipoLuma: m.tipo_luma, nombreEnLuma: m.nombre_en_luma, motivo: '' },
  );
  if (filasMapa) {
    errores.push(...repetidos('mapa-paquetes.csv', 'el producto', filasMapa.filter((f) => f.valores.producto).map((f) => ({ fila: f.fila, clave: f.valores.producto }))));
  }

  const refs: Referencias =
    filasPaquetes && filasReservas
      ? {
          codigosPaquetes: new Set(filasPaquetes.map((f) => f.valores.codigo).filter(Boolean)),
          codigosReservas: new Set(filasReservas.map((f) => f.valores.codigo).filter(Boolean)),
          ids: new Set(filasReservas.map((f) => f.valores.id_acuity).filter(Boolean)),
          // Un tipo de grupo vale si sale en las citas o en los paquetes: puede no tener citas en este export.
          tipos: new Set([
            ...filasReservas.map((f) => f.valores.tipo),
            ...filasPaquetes.flatMap((f) => (f.valores.tipos ?? '').split('|').map((t) => t.trim())),
          ].filter(Boolean)),
        }
      : null;
  const decisionesLeidas = revisar('decisiones', (await leerArchivo(carpeta, 'decisiones', errores)) ?? [], esquemaDecision(refs), errores);
  const decisiones: Decision[] = decisionesLeidas.map(({ dato }) => dato);
  errores.push(...repetidos('decisiones.csv', 'la decisión', decisionesLeidas.map(({ fila, dato }) => ({ fila, clave: llaveDecision(dato) }))));

  // R1: paquetes y reservas salieron del mismo export. Se compara el instante, no cómo se escribió.
  const horas = new Map<number, string>();
  for (const { dato } of [...paquetesLeidos, ...reservasLeidas]) {
    const t = Date.parse(dato.exportado_el);
    if (!horas.has(t)) horas.set(t, dato.exportado_el);
  }
  if (horas.size > 1) {
    errores.push(`paquetes.csv y reservas.csv no salieron del mismo export: «exportado_el» trae horas distintas (${[...horas.values()].join(', ')})`);
  }

  if (errores.length > 0) throw new ErrorAcuity(errores);
  return { clientas, paquetes, reservas, mapa, decisiones, exportadoEl: horas.values().next().value ?? null };
}
