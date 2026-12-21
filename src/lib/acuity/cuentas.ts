import { normalizePhone } from '@/lib/phone';
import { ErrorAcuity } from './errores';
import type { Clienta, DatosAcuity, PaqueteAcuity, Pendiente, ReservaAcuity } from './formato';

export type { Pendiente } from './formato';

/**
 * Juntar las cuentas de Acuity con las de LÜMA (spec §6, con R10, R11, R12 y R23 de la §16). Una cuenta mal juntada le
 * da a una alumna las clases de otra: nada se junta solo por parecido. El correo limpio se compara exacto; lo que solo
 * se parece (celular, nombre, Gmail) sale como par para decidir en `decisiones.csv`.
 */

/** Sin espacios a los lados y en minúsculas; '' si va vacío. */
export const limpiarCorreo = (s: string): string => s.trim().toLowerCase();

const GMAIL = new Set(['gmail.com', 'googlemail.com']);

/** El buzón real de un Gmail: sin puntos ni lo que va después de `+`, en gmail.com. Otros dominios, solo limpios. */
export function gmailCanonico(correo: string): string {
  const c = limpiarCorreo(correo);
  const at = c.lastIndexOf('@');
  if (at < 0 || !GMAIL.has(c.slice(at + 1))) return c;
  return `${c.slice(0, at).split('+')[0].replaceAll('.', '')}@gmail.com`;
}

/** Nombre completo sin acentos, en minúsculas y con un solo espacio entre palabras. */
export function nombreCanonico(nombre: string, apellido: string): string {
  return `${nombre} ${apellido}`
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .join(' ');
}

export type Existente = { id: string; active: boolean };

export type AlumnaPlan = {
  correo: string; nombre: string; apellido: string; telefono: string | null; // telefono = normalizePhone(...).display
  existente: Existente | null;
  avisos: string[];
};
export type Par = { a: string; b: string; por: ('telefono' | 'nombre' | 'gmail')[] };

/**
 * Una cuenta de LÜMA que se puede parecer a una de Acuity (la lee la foto de T7). `email` tal como está guardado;
 * `nombreCanonico` y `gmail` con las funciones de este archivo. `active` hace falta para que una decisión `juntar`
 * hacia una cuenta desactivada quede pendiente (R12).
 */
export type CuentaParecida = { id: string; email: string; phone: string | null; nombreCanonico: string; gmail: string; active: boolean };

/** Una cuenta con `caso=cuenta_existente` y `no_traer` que aparece en el export: no se trae nada suyo (R12). */
export type CuentaNoTraida = { correo: string; existente: Existente | null };

export type Cuentas = {
  /** Una por correo que queda, ordenadas por correo. */
  alumnas: Map<string, AlumnaPlan>;
  /** Todos los pares encontrados, decididos o no, ordenados por `a|b`. */
  pares: Par[];
  pendientes: Pendiente[];
  /** Solo los correos de Acuity que se juntan en otro: correo → correo que queda (ya resuelto hasta el final). */
  alias: Map<string, string>;
  /** Las cuentas con `no_traer`: sus paquetes y reservas no entran (T5 y T7 les ponen su motivo). */
  noTraidas: CuentaNoTraida[];
};

/**
 * Limpia los correos de clientas, paquetes y reservas y aplica las decisiones `caso=correo` (R10): si la clave es un
 * código, ese correo va a ese paquete; si es un `id_acuity`, a esa reserva. Solo llena los que van sin correo: si el
 * renglón ya trae otro, lanza `ErrorAcuity` (una clave mal escrita no manda un paquete a otra alumna; para cambiar de
 * dueña está `caso=codigo`). Pura e idempotente; no toca la entrada.
 */
export function aplicarCorreosDecididos(datos: DatosAcuity): DatosAcuity {
  const decidido = new Map<string, string>();
  for (const d of datos.decisiones) if (d.caso === 'correo') decidido.set(d.clave, limpiarCorreo(d.correo));
  const errores: string[] = [];
  const llenar = (clave: string, correo: string, error: (trae: string) => string) => {
    const limpio = limpiarCorreo(correo);
    const nuevo = decidido.get(clave);
    if (nuevo === undefined || limpio === nuevo) return limpio;
    if (limpio === '') return nuevo;
    errores.push(error(limpio));
    return limpio;
  };
  const paquetes = datos.paquetes.map((p) => ({
    ...p,
    correo: llenar(p.codigo, p.correo, (trae) => `decisiones.csv: el paquete ${p.codigo} ya trae ${trae}; para cambiar de dueña usa caso=codigo`),
  }));
  const reservas = datos.reservas.map((r) => ({
    ...r,
    correo: llenar(r.idAcuity, r.correo, (trae) => `decisiones.csv: la reserva ${r.idAcuity} ya trae ${trae}; caso=correo solo llena las que van sin correo`),
  }));
  if (errores.length > 0) throw new ErrorAcuity(errores.sort(porTexto));
  return { ...datos, clientas: datos.clientas.map((c) => ({ ...c, correo: limpiarCorreo(c.correo) })), paquetes, reservas };
}

type Filas = { clientas: Clienta[]; reservas: ReservaAcuity[]; paquetes: PaqueteAcuity[] };
type Rasgos = { telefonos: Set<string>; nombres: Set<string>; gmail: string };

const porTexto = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const enLista = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);
const nombreVisible = (nombre: string, apellido: string) => `${nombre} ${apellido}`.trim().split(/\s+/).join(' ');
const digitos = (telefono: string | null | undefined) => (telefono ? (normalizePhone(telefono)?.digits ?? null) : null);

/** Las filas de cada correo, en un orden que no depende del archivo: clientas por renglón, reservas de la más reciente. */
function agrupar(datos: DatosAcuity): Map<string, Filas> {
  const g = new Map<string, Filas>();
  const de = (correo: string) => {
    let f = g.get(correo);
    if (!f) g.set(correo, (f = { clientas: [], reservas: [], paquetes: [] }));
    return f;
  };
  for (const c of datos.clientas) if (limpiarCorreo(c.correo)) de(limpiarCorreo(c.correo)).clientas.push(c);
  for (const r of datos.reservas) if (limpiarCorreo(r.correo)) de(limpiarCorreo(r.correo)).reservas.push(r);
  for (const p of datos.paquetes) if (limpiarCorreo(p.correo)) de(limpiarCorreo(p.correo)).paquetes.push(p);
  for (const f of g.values()) {
    f.clientas.sort((a, b) => a.fila - b.fila);
    f.reservas.sort((a, b) => Date.parse(b.reservadaEl) - Date.parse(a.reservadaEl) || b.fila - a.fila);
    f.paquetes.sort((a, b) => porTexto(b.compradoEl ?? '', a.compradoEl ?? '') || b.fila - a.fila);
  }
  return g;
}

/**
 * Nombre, apellido y celular de un correo: de su fila de `clientas.csv` (con varias, la que coincide con su reserva
 * más reciente; si ninguna, la última); si no tiene, de su reserva más reciente; si tampoco, de `nombre_de_quien` de
 * su paquete. Avisa si sus filas de clientas no coinciden en nombre o celular.
 */
function datosDe(f: Filas | undefined, existente: boolean): Pick<AlumnaPlan, 'nombre' | 'apellido' | 'telefono' | 'avisos'> {
  const avisos: string[] = [];
  const clientas = f?.clientas ?? [];
  const reservas = f?.reservas ?? [];
  const reciente = reservas.find((r) => nombreCanonico(r.nombre, r.apellido) !== '');
  let fuente: { nombre: string; apellido: string; telefono: string } | null = null;

  // Todas sus filas cuentan para el aviso (clientas, reservas y `nombre_de_quien`): un correo compartido por mamá e
  // hija se ve aquí.
  const nombres = new Map<string, string>();
  const todos = [
    ...clientas.map((c) => [c.nombre, c.apellido]),
    ...reservas.map((r) => [r.nombre, r.apellido]),
    ...(f?.paquetes ?? []).map((p) => [p.nombreDeQuien, '']),
  ];
  for (const [nombre, apellido] of todos) {
    const k = nombreCanonico(nombre, apellido);
    if (k && !nombres.has(k)) nombres.set(k, nombreVisible(nombre, apellido));
  }
  if (nombres.size > 1) avisos.push(`Dos filas de Acuity con este correo y distinto nombre: ${[...nombres.values()].join(', ')}`);
  const tels = new Map<string, string>();
  for (const x of clientas) {
    if (!x.telefono.trim()) continue;
    const k = digitos(x.telefono) ?? x.telefono.trim();
    if (!tels.has(k)) tels.set(k, x.telefono.trim());
  }
  if (tels.size > 1) avisos.push(`Dos filas de Acuity con este correo y distinto celular: ${[...tels.values()].join(', ')}`);

  if (clientas.length > 0) {
    fuente = clientas.at(-1)!;
    if (reciente) {
      const kNombre = nombreCanonico(reciente.nombre, reciente.apellido);
      const kTel = digitos(reciente.telefono);
      let mejor = 0;
      for (const c of clientas) {
        const puntos = (nombreCanonico(c.nombre, c.apellido) === kNombre ? 2 : 0) + (kTel && digitos(c.telefono) === kTel ? 1 : 0);
        if (puntos >= mejor && puntos > 0) [mejor, fuente] = [puntos, c];
      }
    }
  } else if (reciente) {
    fuente = reciente;
  } else {
    const p = (f?.paquetes ?? []).find((x) => x.nombreDeQuien.trim() !== '');
    fuente = { nombre: p ? nombreVisible(p.nombreDeQuien, '') : '', apellido: '', telefono: '' };
  }

  // Si su fila no trae celular, el de otra de sus filas (clientas de la última a la primera, luego sus reservas).
  const crudo =
    [fuente, ...[...clientas].reverse(), ...reservas].map((x) => x.telefono.trim()).find((t) => t !== '') ?? '';
  const tel = crudo ? normalizePhone(crudo) : null;
  if (crudo && !tel && !existente) avisos.push(`No se pudo leer su celular (${crudo})`);
  return { nombre: fuente.nombre.trim(), apellido: fuente.apellido.trim(), telefono: tel?.display ?? null, avisos };
}

function rasgosAcuity(correo: string, f: Filas | undefined): Rasgos {
  const telefonos = new Set<string>();
  const nombres = new Set<string>();
  for (const x of [...(f?.clientas ?? []), ...(f?.reservas ?? [])]) {
    const t = digitos(x.telefono);
    if (t) telefonos.add(t);
    const n = nombreCanonico(x.nombre, x.apellido);
    if (n) nombres.add(n);
  }
  for (const p of f?.paquetes ?? []) {
    const n = nombreCanonico(p.nombreDeQuien, '');
    if (n) nombres.add(n);
  }
  return { telefonos, nombres, gmail: gmailCanonico(correo) };
}

function rasgosLuma(cuentas: CuentaParecida[]): Rasgos {
  const telefonos = new Set<string>();
  const nombres = new Set<string>();
  for (const c of cuentas) {
    const t = digitos(c.phone);
    if (t) telefonos.add(t);
    const n = nombreCanonico(c.nombreCanonico, '');
    if (n) nombres.add(n);
  }
  return { telefonos, nombres, gmail: gmailCanonico(cuentas[0].gmail || cuentas[0].email) };
}

const comparten = (a: Set<string>, b: Set<string>) => [...a].some((x) => b.has(x));

function compararRasgos(x: Rasgos, y: Rasgos): Par['por'] {
  const por: Par['por'] = [];
  if (comparten(x.telefonos, y.telefonos)) por.push('telefono');
  if (comparten(x.nombres, y.nombres)) por.push('nombre');
  if (x.gmail === y.gmail) por.push('gmail');
  return por;
}

const QUE = { telefono: 'mismo celular', nombre: 'mismo nombre', gmail: 'el mismo Gmail' } as const;

/**
 * Junta por correo exacto, arma los pares para decidir y lista lo pendiente. `datos` ya viene de
 * `aplicarCorreosDecididos`. `conAlgo`: los correos limpios con algo que traer (T5, con R2 y R23). `existentes`: las
 * cuentas de LÜMA por correo limpio. `parecidas`: las cuentas de LÜMA que se parecen (R11).
 *
 * - Se crea una alumna por cada correo de `conAlgo` que queda después de las decisiones `par`, salvo los `no_traer`.
 * - Pares entre correos de `conAlgo`, y de cada uno contra las cuentas de LÜMA de `parecidas` (no entre dos de LÜMA,
 *   ni contra su propia cuenta).
 * - Su cuenta de LÜMA con el correo en otras mayúsculas cuenta como su cuenta (`existente`), con pendiente
 *   `correo_en_mayusculas`: la corrida real no arranca hasta corregirlo en el panel.
 * - Lanza `ErrorAcuity` con todo junto si las decisiones `par` no cuadran (queda que no es del par, un correo que se
 *   junta con dos, un círculo, una cuenta de LÜMA que se movería, o `juntar` junto con `no_traer`).
 */
export function juntarCuentas(
  datos: DatosAcuity,
  conAlgo: ReadonlySet<string>,
  existentes: ReadonlyMap<string, Existente>,
  parecidas: readonly CuentaParecida[],
): Cuentas {
  const errores: string[] = [];
  const filas = agrupar(datos);

  const noTraer = new Set<string>();
  const decisionPar = new Map<string, { juntar: boolean; queda: string | null }>();
  for (const d of datos.decisiones) {
    if (d.caso === 'cuenta_existente') noTraer.add(limpiarCorreo(d.correo));
    if (d.caso === 'par') {
      const clave = d.clave.split('|').map(limpiarCorreo).sort(porTexto).join('|');
      decisionPar.set(clave, { juntar: d.decision === 'juntar', queda: d.queda === null ? null : limpiarCorreo(d.queda) });
    }
  }

  const enJuego = [...new Set([...conAlgo].map(limpiarCorreo))].filter((c) => c !== '' && !noTraer.has(c)).sort(porTexto);
  const deAcuity = new Set(enJuego);

  // Las cuentas de LÜMA por correo limpio (con mayúsculas distintas pueden ser dos).
  const luma = new Map<string, CuentaParecida[]>();
  for (const p of [...parecidas].sort((a, b) => porTexto(a.email, b.email) || porTexto(a.id, b.id))) {
    const k = limpiarCorreo(p.email);
    if (k) luma.set(k, [...(luma.get(k) ?? []), p]);
  }
  const soloLuma = [...luma.keys()].filter((c) => !deAcuity.has(c) && !noTraer.has(c)).sort(porTexto);

  // Su cuenta de LÜMA: la del mapa de existentes, o la parecida con el mismo correo (aunque traiga otras mayúsculas).
  const cuentaDe = (correo: string): Existente | null => {
    const e = existentes.get(correo);
    if (e) return { id: e.id, active: e.active };
    const ps = luma.get(correo);
    const p = ps?.find((x) => x.email === correo) ?? ps?.[0];
    return p ? { id: p.id, active: p.active } : null;
  };


  // Pares: entre correos de Acuity, y de Acuity contra las cuentas de LÜMA.
  const rasgos = new Map<string, Rasgos>();
  for (const c of enJuego) rasgos.set(c, rasgosAcuity(c, filas.get(c)));
  for (const c of soloLuma) rasgos.set(c, rasgosLuma(luma.get(c)!));
  const pares: Par[] = [];
  const agregar = (x: string, y: string) => {
    const por = compararRasgos(rasgos.get(x)!, rasgos.get(y)!);
    if (por.length === 0) return;
    const [a, b] = [x, y].sort(porTexto);
    pares.push({ a, b, por });
  };
  for (let i = 0; i < enJuego.length; i++) for (let j = i + 1; j < enJuego.length; j++) agregar(enJuego[i], enJuego[j]);
  for (const x of enJuego) for (const y of soloLuma) agregar(x, y);
  pares.sort((p, q) => porTexto(`${p.a}|${p.b}`, `${q.a}|${q.b}`));

  const pendientes: Pendiente[] = [];
  for (const p of pares) {
    if (decisionPar.has(`${p.a}|${p.b}`)) continue;
    const queTienen = enLista(p.por.map((x) => QUE[x]));
    const enLuma = [p.a, p.b].filter((c) => cuentaDe(c) !== null).map((c) => ` ${c} ya tiene cuenta en LÜMA.`).join('');
    pendientes.push({
      tipo: 'par',
      clave: `${p.a}|${p.b}`,
      detalle: `Pueden ser la misma persona (${queTienen}).${enLuma} Decidir en decisiones.csv: juntar (y cuál correo se queda) o separadas.`,
    });
  }

  // Decisiones juntar: quién se va a qué correo.
  const siguiente = new Map<string, string>();
  for (const [clave, d] of [...decisionPar].sort(([a], [b]) => porTexto(a, b))) {
    if (!d.juntar) continue;
    const [a, b] = clave.split('|');
    const queda = d.queda ?? '';
    if (queda !== a && queda !== b) {
      errores.push(`decisiones.csv: el par ${clave} dice que se queda ${queda}, que no es ninguno de los dos`);
      continue;
    }
    const sale = queda === a ? b : a;
    const negado = [a, b].find((c) => noTraer.has(c));
    if (negado) {
      errores.push(`decisiones.csv: ${negado} dice no_traer y también se junta en el par ${clave}: decide solo una`);
      continue;
    }
    // Una cuenta que ya existe en LÜMA no se mueve: si lo suyo se fuera a otro correo, la alumna quedaría con dos.
    if (luma.has(sale) || (deAcuity.has(sale) && cuentaDe(sale) !== null)) {
      const dos = cuentaDe(queda) !== null || luma.has(queda);
      errores.push(
        `decisiones.csv: el par ${clave} junta en ${queda}, pero ${sale} ya es una cuenta de LÜMA y no se mueve: ${
          dos ? 'las dos ya son cuentas de LÜMA, déjalas separadas' : 'solo se puede juntar hacia la cuenta de LÜMA, o dejarlas separadas'
        }`,
      );
      continue;
    }
    if (!deAcuity.has(sale)) continue; // ya no trae nada: la decisión quedó de un export anterior
    if (!deAcuity.has(queda) && !luma.has(queda)) {
      errores.push(`decisiones.csv: el par ${clave} junta en ${queda}, que no trae nada ni es una cuenta de LÜMA que se le parezca`);
      continue;
    }
    const antes = siguiente.get(sale);
    if (antes !== undefined) {
      errores.push(`decisiones.csv: ${sale} se junta con ${antes} y también con ${queda}: decide solo una`);
      continue;
    }
    siguiente.set(sale, queda);
  }

  const raiz = new Map<string, string>();
  const vueltas = new Set<string>();
  for (const c of enJuego) {
    const camino = [c];
    let x = c;
    while (siguiente.has(x)) {
      x = siguiente.get(x)!;
      const i = camino.indexOf(x);
      if (i >= 0) {
        const ciclo = camino.slice(i);
        const desde = ciclo.indexOf([...ciclo].sort(porTexto)[0]);
        const vuelta = [...ciclo.slice(desde), ...ciclo.slice(0, desde)];
        vueltas.add(`decisiones.csv: las decisiones de juntar dan la vuelta (${[...vuelta, vuelta[0]].join(' → ')}): en una de ellas debe quedarse el otro correo`);
        break;
      }
      camino.push(x);
    }
    raiz.set(c, x);
  }
  errores.push(...[...vueltas].sort(porTexto));
  if (errores.length > 0) throw new ErrorAcuity(errores);

  const alias = new Map<string, string>();
  const juntados = new Map<string, string[]>();
  for (const c of enJuego) {
    const r = raiz.get(c)!;
    if (r === c) continue;
    alias.set(c, r);
    juntados.set(r, [...(juntados.get(r) ?? []), c]);
  }

  const alumnas = new Map<string, AlumnaPlan>();
  for (const r of [...new Set(raiz.values())].sort(porTexto)) {
    const existente = cuentaDe(r);
    const vienen = juntados.get(r) ?? [];
    // Si se queda una cuenta de LÜMA sin filas en Acuity, sus datos de Acuity son los del primero que se le junta
    // (no se guardan: es una cuenta existente).
    const datosAlumna = datosDe(filas.get(deAcuity.has(r) ? r : vienen[0]), existente !== null);
    const avisos = [...datosAlumna.avisos];
    if (vienen.length > 0) avisos.push(`Se le junta lo de ${enLista(vienen)} (decisiones.csv)`);
    alumnas.set(r, { correo: r, nombre: datosAlumna.nombre, apellido: datosAlumna.apellido, telefono: datosAlumna.telefono, existente, avisos });

    const mal = (luma.get(r) ?? []).filter((p) => p.email !== r);
    const correosGuardados = (c: string) => {
      const ps = luma.get(c) ?? [];
      const e = existentes.get(c);
      return [...ps.map((x) => x.email), ...(e && !ps.some((x) => x.id === e.id) ? [c] : [])];
    };
    const ids = new Set([...(luma.get(r) ?? []).map((p) => p.id), ...(existentes.has(r) ? [existentes.get(r)!.id] : [])]);
    if (mal.length > 0 && ids.size > 1) {
      pendientes.push({
        tipo: 'correo_en_mayusculas',
        clave: r,
        detalle: `En LÜMA hay ${ids.size} cuentas con el mismo correo (${enLista(correosGuardados(r).map((e) => `«${e}»`))}): revisar a mano antes de la corrida.`,
      });
    } else if (mal.length > 0) {
      pendientes.push({
        tipo: 'correo_en_mayusculas',
        clave: r,
        detalle: `Su cuenta en LÜMA tiene el correo escrito ${mal.map((p) => `«${p.email}»`).join(', ')}: así no puede entrar con su código. Corregirlo en el panel con «Corregir sus datos» (lo guarda en minúsculas) antes de la corrida.`,
      });
    }
    if (existente && !existente.active) {
      pendientes.push({
        tipo: 'cuenta_desactivada',
        clave: r,
        detalle: 'Su cuenta en LÜMA está desactivada y el panel no la puede reactivar: escribir no_traer en decisiones.csv (caso=cuenta_existente) y atenderla a mano, o reactivarla en la base antes de la corrida.',
      });
    }
  }

  const noTraidas: CuentaNoTraida[] = [...noTraer]
    .filter((c) => filas.has(c) || [...conAlgo].some((x) => limpiarCorreo(x) === c))
    .sort(porTexto)
    .map((correo) => ({ correo, existente: cuentaDe(correo) }));

  const orden: Pendiente['tipo'][] = ['par', 'correo_en_mayusculas', 'cuenta_desactivada'];
  pendientes.sort((p, q) => orden.indexOf(p.tipo) - orden.indexOf(q.tipo) || porTexto(p.clave, q.clave));
  return { alumnas, pares, pendientes, alias, noTraidas };
}
