import type { BookingRules } from './rules';
import { addDays, daysBetween, studioDate, studioInstant } from './time';

/** Estados de una reserva que ocupan su reformer. */
export const HOLDING = ['reservada', 'tomada', 'falta'];
/** Estados que gastan la clase del día en el Ilimitado con el ajuste encendido: los de arriba y la cancelada tarde. */
export const USES_DAY = [...HOLDING, 'cancelada_tarde'];

/** Una reserva de la clase que se cancela. `ilimitado` y `devuelta` (el equipo ya le devolvió esa clase) solo cuentan en las perdidas. */
export type ReservaAlCancelar = { id: string; studentId: string; status: string; ilimitado: boolean; devuelta: boolean };
/**
 * Qué pasa si el estudio cancela la clase (regla 10), en un solo lugar: lo hace `cancelClassInTx` y lo anuncia antes el panel
 * (`ClaseEquipo.siSeCancela`). `avisos`: una reserva por alumna, la de su aviso. Reciben uno las que tienen lugar y, si no
 * tienen otro, la que canceló tarde y le costó (con Ilimitado solo si cancelar tarde gasta el día). `regresan`: las reservas
 * por las que le regresa algo, su clase o su día; a una ya devuelta no le regresa otra vez.
 */
export function alCancelarLaClase(reservas: readonly ReservaAlCancelar[], ilimitadoTardeGastaDia: boolean): { avisos: ReservaAlCancelar[]; regresan: ReservaAlCancelar[] } {
  const leCosto = (b: ReservaAlCancelar) => HOLDING.includes(b.status) || (b.status === 'cancelada_tarde' && (!b.ilimitado || ilimitadoTardeGastaDia));
  const suyas = reservas.filter(leCosto);
  const avisos = new Map<string, ReservaAlCancelar>();
  // Primero las que tienen lugar: si canceló tarde y volvió a reservar, un solo aviso, el de siempre.
  for (const b of [...suyas.filter((x) => HOLDING.includes(x.status)), ...suyas]) if (!avisos.has(b.studentId)) avisos.set(b.studentId, b);
  return { avisos: [...avisos.values()], regresan: suyas.filter((b) => !b.devuelta) };
}

/** Los estados que gastan la clase del día del Ilimitado, según el ajuste `ilimitadoTardeGastaDia` (H9). */
export function usesDay(rules: Pick<BookingRules, 'ilimitadoTardeGastaDia'>): string[] {
  return rules.ilimitadoTardeGastaDia ? USES_DAY : HOLDING;
}

const MIN = 60_000;
/** Una hora en milisegundos: la misma para decidir a tiempo o tarde y para contar quién pierde tiempo (`vistaPreviaRegla`). */
export const HOUR = 60 * MIN;

/** Un paquete como lo necesitan las decisiones: su saldo ya sumado y sus pausas aceptadas. */
export type PackageView = {
  id: string;
  /** Vacío = ilimitado. */
  classes: number | null;
  startsOn: string;
  expiresOn: string;
  balance: number;
  pauses: { from: string; to: string }[];
  /** El paquete al que espera en fila (regla 1), o null. */
  followsId: string | null;
  /** Los días de su vigencia: el vencimiento de uno en fila es su inicio más estos días. */
  validityDays: number;
  /** Cuándo se le dio (milisegundos), para el desempate de la regla 1. Opcional: lo llena `loadPackages`. */
  grantedAt?: number;
  /** Su nombre («12 clases»), para decirlo en pantalla («Después: …», el boleto con varios). Opcional: lo llena `loadPackages`. */
  name?: string;
  /**
   * Anulado (3a, spec del dinero §3.9): solo lo trae `loadPackages` con `conAnulados` (Tus movimientos, la ficha, las
   * invariantes); sin la opción, los anulados ni salen. Nunca espera ni se le espera en fila.
   */
  anulado?: boolean;
};

/** ¿El paquete sirve para una clase de esa fecha? Dentro de su vigencia y fuera de sus pausas. */
export function coversDate(p: Pick<PackageView, 'startsOn' | 'expiresOn' | 'pauses'>, date: string): boolean {
  return p.startsOn <= date && date <= p.expiresOn && !p.pauses.some((x) => x.from <= date && date <= x.to);
}

/** Días de una pausa, contando el primero y el último. */
export const spanDays = (from: string, to: string) => daysBetween(from, to) + 1;

/** Días de pausa que ya lleva aceptados el paquete. */
export const pausedDays = (pkg: Pick<PackageView, 'pauses'>) => pkg.pauses.reduce((n, x) => n + spanDays(x.from, x.to), 0);

/** Cuántas letras puede tener lo que escribe con «Otro». La base pone el mismo tope (`freeze_reason_note_check`). */
export const REASON_NOTE_MAX = 140;

/**
 * Cuántas clases de ese día lleva la alumna con el Ilimitado: la suma de todos sus Ilimitados.
 * El tope del Ilimitado es por alumna, no por paquete. Las que tomó con un paquete de clases no cuentan.
 */
export function unlimitedUsed(packages: Pick<PackageView, 'id' | 'classes'>[], usedThatDay: Record<string, number>): number {
  return packages.filter((p) => p.classes === null).reduce((sum, p) => sum + (usedThatDay[p.id] ?? 0), 0);
}

/**
 * Regla 1: el paquete espera en fila (a `followsId`) y todavía no empieza. Sus fechas son provisionales.
 * Vive aquí (y no en `fila.ts`) para que lo usen las decisiones puras sin importar la base.
 */
export const enFila = (p: Pick<PackageView, 'followsId' | 'startsOn' | 'anulado'>, today: string): boolean => !p.anulado && p.followsId !== null && p.startsOn > today;

/** «Faltan menos de 6 horas» (con 1, «Faltan menos de 1 hora»): Mis clases, «Tu clase», cancelar, cambiar de clase y los errores del servidor. */
export const faltanMenos = (cancelarHoras: number) => `Faltan menos de ${cancelarHoras} ${cancelarHoras === 1 ? 'hora' : 'horas'}`;

/**
 * Para lo que ve la alumna (boleto, menú y Mis clases): ¿espera de verdad a que se acabe otro? Es `enFila`, salvo que el
 * primero de adelante que no está en fila ya no tenga clases (ni sea Ilimitado): entonces ya no espera a nada, tiene día
 * de inicio y se pinta como un paquete que empieza otro día (el caso raro de un paquete dado con fecha de inicio, con
 * todas sus clases reservadas y otro detrás; decidido por Fable el 2026-12-05). Los de en medio de la fila sin clases se
 * saltan: el de atrás sigue esperando al de adelante de ellos. Uno que espera a un paquete que no está en `pkgs` sigue
 * en fila. El servidor (pausas, reservas) sigue con `enFila`.
 */
export function esperaEnFila(
  p: Pick<PackageView, 'id' | 'followsId' | 'startsOn'>,
  pkgs: Pick<PackageView, 'id' | 'followsId' | 'startsOn' | 'expiresOn' | 'classes' | 'balance'>[],
  today: string,
): boolean {
  if (!enFila(p, today)) return false;
  const vistos = new Set([p.id]);
  let lider = pkgs.find((x) => x.id === p.followsId);
  while (lider && !vistos.has(lider.id)) {
    if (lider.expiresOn >= today && (lider.classes === null || lider.balance > 0)) return true;
    if (!enFila(lider, today)) return false;
    vistos.add(lider.id);
    const sigue = lider.followsId;
    lider = pkgs.find((x) => x.id === sigue);
  }
  return true;
}

/**
 * «Te quedan pocas clases» (regla 13, decidido por el usuario el 2026-12-04): cuántas clases le quedan sumando todos sus
 * paquetes de clases vigentes (el que usa y los que esperan en fila), como el saldo del menú, y el paquete que da la
 * clave del aviso (`pocas:<id>`): el que se le dio al último de sus paquetes de clases vigentes, le queden clases o no
 * (`grantedAt`; sin él, el último en el orden de la regla 1). Así sale una sola vez cada vez que la suma baja (las
 * siguientes reservas dan la misma clave) y vuelve a poder salir cuando recibe otro paquete, que pasa a ser el último,
 * aunque venza antes que uno viejo ya gastado. Aunque el último ya se haya gastado, la clave sigue siendo la suya: si no,
 * regresaría a la de uno que ya avisó y no volvería a salir (revisiones del 2026-12-04 y 05).
 * null si ya no le queda ninguna, o con un Ilimitado vigente (en uso o en fila): con el Ilimitado nunca son pocas.
 */
export function pocasQuedan(pkgs: Pick<PackageView, 'id' | 'classes' | 'expiresOn' | 'balance' | 'startsOn' | 'followsId' | 'grantedAt'>[], today: string): { quedan: number; packageId: string } | null {
  const vigentes = pkgs.filter((p) => p.expiresOn >= today);
  if (vigentes.some((p) => p.classes === null)) return null;
  const quedan = vigentes.reduce((n, p) => n + Math.max(p.balance, 0), 0);
  if (quedan === 0) return null;
  // El que se le dio al último; sin `grantedAt` (o si empatan), el último en el orden de la regla 1 y luego el id.
  const orden = ordenRegla1(pkgs);
  const ultimo = [...vigentes].sort((a, b) => (a.grantedAt !== undefined && b.grantedAt !== undefined ? b.grantedAt - a.grantedAt : 0) || orden(b, a))[0];
  return { quedan, packageId: ultimo.id };
}

/**
 * Regla 1: ¿tiene, detrás de este paquete, otro que todavía le sirve? Con uno así no sale «Tu paquete vence» y Mis
 * clases no marca «Vence en…»: sus clases siguen con el otro. («Te quedan pocas clases» ya no lo usa: cuenta la suma de
 * todos sus paquetes, `pocasQuedan`.) Sirve uno que lo espera en fila
 * (directo o detrás de otro de la fila, por `followsId`) y todavía no empieza, o que ya empezó, no ha vencido y le quedan
 * clases (o es Ilimitado). Uno que ya empezó y se gastó, o ya venció, no cuenta: el primero vuelve a ser el único que
 * tiene (casos de Fable del 2d: A recupera sus clases después de que B empezó y se acabó).
 */
export function haySiguiente(
  pkgs: Pick<PackageView, 'id' | 'followsId' | 'startsOn' | 'expiresOn' | 'classes' | 'balance'>[],
  packageId: string,
  today: string,
): boolean {
  const vistos = new Set([packageId]);
  const pendientes = [packageId];
  while (pendientes.length > 0) {
    const id = pendientes.shift()!;
    for (const q of pkgs) {
      if (q.followsId !== id || vistos.has(q.id)) continue;
      if (enFila(q, today) || (q.startsOn <= today && q.expiresOn >= today && (q.classes === null || q.balance > 0))) return true;
      vistos.add(q.id);
      pendientes.push(q.id);
    }
  }
  return false;
}

/**
 * Reglas 1 y 2: el paquete con el que se reserva una clase de esa fecha, o null si no hay.
 * `usedThatDay` dice cuántas clases lleva ese día cada paquete (solo importa para el Ilimitado).
 * El tope del Ilimitado es por alumna (`unlimitedUsed`, con todos sus paquetes).
 * `among`: elige solo entre esos paquetes (la pausa que mueve la fila, `pasarAlDeAdelante`); el tope sigue contando todos.
 */
export function pickPackage(
  packages: PackageView[],
  date: string,
  usedThatDay: Record<string, number>,
  rules: Pick<BookingRules, 'ilimitadoPorDia'>,
  among?: ReadonlySet<string>,
): PackageView | null {
  const usedUnlimited = unlimitedUsed(packages, usedThatDay);
  const ok = packages.filter((p) => (!among || among.has(p.id)) && coversDate(p, date) && (p.classes === null ? usedUnlimited < rules.ilimitadoPorDia : p.balance > 0));
  ok.sort(ordenRegla1(packages));
  return ok[0] ?? null;
}

/**
 * Cambiar de clase (regla 5, cambiada el 2026-12-04): por qué una clase de esa fecha no se puede tomar de ninguno de sus
 * paquetes, o null si alguno sirve. `packages` son los que quedan al soltar la reserva vieja (`paquetesAlSoltar`), así
 * que es la misma pregunta que al reservar (`pickPackage`). En el Ilimitado el tope del día es por alumna: `usedThatDay`
 * ya deja fuera la reserva que suelta. El texto es el que lee la alumna (H10): con un solo paquete vigente dice por qué
 * con «tu paquete»; con varios, «tus paquetes».
 */
export function fueraDelPaquete(
  packages: PackageView[],
  date: string,
  usedThatDay: Record<string, number>,
  rules: Pick<BookingRules, 'ilimitadoPorDia'>,
  today: string,
): string | null {
  if (pickPackage(packages, date, usedThatDay, rules)) return null;
  const vigentes = packages.filter((p) => p.expiresOn >= today);
  // Un Ilimitado cubre ese día y ya tiene su clase (o sus clases) de ese día, y ningún otro sirve.
  if (vigentes.some((p) => p.classes === null && coversDate(p, date))) {
    return rules.ilimitadoPorDia === 1 ? 'Ese día ya tienes tu clase del Ilimitado.' : `Ese día ya tienes tus ${rules.ilimitadoPorDia} clases del Ilimitado.`;
  }
  // La pausa de uno que ya empezó y tiene con qué es lo que se lo impide, aunque tenga otro en fila que todavía no empieza
  // (duda 2, decidido por el usuario el 2026-12-04): el mismo orden que Elegir lugar (`creditFor`).
  if (vigentes.length > 1 && vigentes.some((p) => (p.classes === null || p.balance > 0) && p.startsOn <= date && date <= p.expiresOn && p.pauses.some((x) => x.from <= date && date <= x.to))) {
    return 'Esa clase queda fuera de tu paquete: ese día está en pausa.';
  }
  if (vigentes.length > 1) {
    return vigentes.every((p) => date > p.expiresOn) ? 'Esa clase queda fuera de tus paquetes: vencen antes de ese día.' : 'Esa clase queda fuera de tus paquetes. Elige otra fecha.';
  }
  const pkg = vigentes[0];
  if (!pkg) return 'Esa clase queda fuera de tu paquete. Elige otra fecha.';
  if (date > pkg.expiresOn) return 'Esa clase queda fuera de tu paquete: vence antes de ese día.';
  if (date < pkg.startsOn) return 'Esa clase queda fuera de tu paquete: todavía no empieza ese día.';
  if (pkg.pauses.some((x) => x.from <= date && date <= x.to)) return 'Esa clase queda fuera de tu paquete: ese día está en pausa.';
  return 'Esa clase queda fuera de tu paquete. Elige otra fecha.';
}

/**
 * El orden de la regla 1, el mismo para reservar (`pickPackage`), Mis clases y Congelar: el que vence primero. Si vencen
 * el mismo día, el Ilimitado (no gasta clases, y la clase del otro le queda para ese mismo día); luego el más viejo
 * (decidido por el usuario el 2026-12-05): el que el otro espera en fila (también más atrás en la fila), si no el que
 * empezó antes, si no el que se dio antes; el id solo al final, para que siempre salga el mismo. `pkgs` son todos sus
 * paquetes, para seguir la fila aunque el de en medio ya no sirva.
 */
export function ordenRegla1(pkgs: Pick<PackageView, 'id' | 'followsId'>[]): (a: Pick<PackageView, 'id' | 'classes' | 'expiresOn' | 'startsOn' | 'followsId' | 'grantedAt'>, b: Pick<PackageView, 'id' | 'classes' | 'expiresOn' | 'startsOn' | 'followsId' | 'grantedAt'>) => number {
  const sigue = new Map(pkgs.map((p) => [p.id, p.followsId]));
  /** ¿`b` espera en fila (directo o más atrás) detrás de `a`? */
  const detras = (a: { id: string }, b: { followsId: string | null }) => {
    const vistos = new Set<string>();
    for (let x = b.followsId; x !== null && x !== undefined && !vistos.has(x); x = sigue.get(x) ?? null) {
      if (x === a.id) return true;
      vistos.add(x);
    }
    return false;
  };
  return (a, b) =>
    a.expiresOn.localeCompare(b.expiresOn) ||
    Number(a.classes !== null) - Number(b.classes !== null) ||
    (detras(a, b) ? -1 : detras(b, a) ? 1 : 0) ||
    a.startsOn.localeCompare(b.startsOn) ||
    (a.grantedAt !== undefined && b.grantedAt !== undefined ? a.grantedAt - b.grantedAt : 0) ||
    a.id.localeCompare(b.id);
}

const conClases = (p: PackageView) => p.classes === null || p.balance > 0;

/**
 * Sus paquetes vigentes (no han vencido; el día que vence todavía cuenta), en este orden:
 * primero los que tienen clases (o el Ilimitado), después los que ya no. Dentro de cada grupo, primero
 * los que sirven hoy (`coversDate`: ya empezaron y hoy no están en pausa) y después los que no; y entre
 * esos, el orden de la regla 1. Así el primero es el que está usando hoy, el mismo con el que reservaría
 * una clase de hoy, y no uno que vence antes pero todavía no empieza o está en pausa.
 */
export function paquetesVigentes<P extends PackageView>(pkgs: P[], today: string): P[] {
  const vigentes = pkgs.filter((p) => p.expiresOn >= today).sort(ordenRegla1(pkgs));
  const sirveHoy = (p: P) => coversDate(p, today);
  const conHoyPrimero = (grupo: P[]) => [...grupo.filter(sirveHoy), ...grupo.filter((p) => !sirveHoy(p))];
  return [...conHoyPrimero(vigentes.filter(conClases)), ...conHoyPrimero(vigentes.filter((p) => !conClases(p)))];
}

/** El paquete que está usando: el primero de `paquetesVigentes`, o null. */
export function paqueteActual<P extends PackageView>(pkgs: P[], today: string): P | null {
  return paquetesVigentes(pkgs, today)[0] ?? null;
}

/**
 * Las fechas de cada paquete que espera en fila y no ha empezado, en el orden de la fila (primero el de adelante).
 * Pura. `bookedDates` son las fechas de sus clases reservadas (en pie) por paquete.
 * - Empieza el día siguiente al vencimiento del de adelante; o, si al de adelante (con clases) ya no le quedan,
 *   el día que empezó ese o hoy, lo que sea más tarde.
 * - Si su primera clase reservada cae antes, empieza ese día (una pausa del de adelante lo alcanzó). Nunca antes de hoy.
 * - Vence a su inicio más su vigencia (y los días de una pausa suya, que en fila no puede tener), pero nunca antes de
 *   su última clase reservada.
 * Uno que espera a un paquete que no está en la lista no se toca. Vive aquí (y `fila.ts` la vuelve a exportar) para que
 * la use la simulación de la lista de espera (`pickPackageAfterHolds`) sin importar la base.
 */
export function filaFechas(pkgs: PackageView[], today: string, bookedDates: Record<string, string[]>): { id: string; startsOn: string; expiresOn: string }[] {
  // Los anulados no cuentan (I17): ni se mueven ni son el de adelante de nadie (`anularPaqueteTx` ya re-enlazó a quien lo esperaba).
  const byId = new Map(pkgs.filter((p) => !p.anulado).map((p) => [p.id, { ...p }]));
  const out: { id: string; startsOn: string; expiresOn: string }[] = [];
  const done = new Set<string>();
  const visit = (id: string, path: Set<string>): void => {
    const p = byId.get(id);
    if (!p || done.has(id) || path.has(id)) return;
    done.add(id);
    if (!p.followsId || !enFila(p, today)) return;
    const leader = byId.get(p.followsId);
    if (!leader) return;
    visit(leader.id, new Set([...path, id]));
    const agotado = leader.classes !== null && leader.balance <= 0;
    let start = agotado ? (leader.startsOn > today ? leader.startsOn : today) : addDays(leader.expiresOn, 1);
    const dates = [...(bookedDates[p.id] ?? [])].sort();
    if (dates.length > 0 && dates[0] < start) start = dates[0];
    if (start < today) start = today;
    let expires = addDays(start, p.validityDays + pausedDays(p));
    const last = dates.at(-1);
    if (last && last > expires) expires = last;
    p.startsOn = start;
    p.expiresOn = expires;
    out.push({ id: p.id, startsOn: start, expiresOn: expires });
  };
  for (const p of pkgs) visit(p.id, new Set());
  return out;
}

/**
 * Al dar un paquete: el de la fila al que va a esperar, o null si empieza ya. Es el último en el orden de la regla 1
 * (el que vence más tarde; si empatan, el más nuevo, revisión del 2026-12-05) entre los vigentes que tienen clases (o son
 * Ilimitado) y los que ya esperan en fila (aunque hayan reservado todas sus clases).
 */
export function ultimoDeLaFila(pkgs: PackageView[], today: string): PackageView | null {
  const candidatos = pkgs.filter((p) => !p.anulado && p.expiresOn >= today && (p.classes === null || p.balance > 0 || enFila(p, today)));
  const orden = ordenRegla1(pkgs);
  candidatos.sort((a, b) => orden(b, a));
  return candidatos[0] ?? null;
}

/** Lo que, de un paquete que se le vendería, decide dónde entra y si le sirve (`grantPackageTx`). */
export type PaqueteNuevo = { classes: number | null; validityDays: number; isTrial: boolean };

/**
 * ¿Venderle hoy ese paquete le deja tomar una clase de `fecha`? (Caso 2 de la revisión del dinero de Fable, decidido por el
 * usuario el 2026-12-12: si no, la venta no se ofrece.) Simula lo que hace `grantPackageTx`: espera en fila detrás de
 * `ultimoDeLaFila` (la muestra no: empieza hoy), con las fechas de `filaFechas` (lo que hace `acomodarFila`), y pregunta lo
 * mismo que al reservar (`pickPackage`, con lo que ya usó ese día). Con un paquete que ese día no le sirve (el Ilimitado ya
 * usado ese día, en pausa, uno por empezar) el nuevo espera detrás y tampoco sirve: antes, «Vender y reservar» cobraba y la
 * reserva fallaba después de «Ya pagó» (sin venta guardada, pero la recepción creía que había cobrado). Pura: la usan el
 * servidor (`recibirAlumna`, antes de vender; `Quedan.venta`) y la puede usar la pantalla. `bookedDates`: las fechas
 * reservadas de los que esperan en fila (`fechasEnFila`).
 */
export function ventaLeSirve(
  pkgs: PackageView[],
  nuevo: PaqueteNuevo,
  fecha: string,
  hoy: string,
  usedThatDay: Record<string, number>,
  rules: Pick<BookingRules, 'ilimitadoPorDia'>,
  bookedDates: Record<string, string[]> = {},
): boolean {
  const lider = nuevo.isTrial ? null : ultimoDeLaFila(pkgs, hoy);
  const startsOn = lider ? addDays(lider.expiresOn, 1) : hoy;
  const suyo: PackageView = {
    id: '(venta)',
    classes: nuevo.classes,
    startsOn,
    expiresOn: addDays(startsOn, nuevo.validityDays),
    balance: nuevo.classes ?? 0,
    pauses: [],
    followsId: lider?.id ?? null,
    validityDays: nuevo.validityDays,
    grantedAt: Number.MAX_SAFE_INTEGER,
  };
  const todos = [...pkgs.map((p) => ({ ...p })), suyo];
  if (lider) {
    for (const f of filaFechas(todos, hoy, bookedDates)) {
      const q = todos.find((x) => x.id === f.id)!;
      q.startsOn = f.startsOn;
      q.expiresOn = f.expiresOn;
    }
  }
  return pickPackage(todos, fecha, usedThatDay, rules) !== null;
}

/**
 * Por qué el paquete que ya tiene no le deja tomar una clase de `fecha` (caso 11 del dinero, dibujo aprobado el 2026-12-12:
 * «A Lucía no le quedan clases para este día» y un renglón con el motivo). Los tres del dibujo, en el orden de
 * `fueraDelPaquete`: un Ilimitado que cubre ese día y ya tiene su clase; uno con clases que ese día está en pausa; uno con
 * clases que todavía no empieza (`desde`: el día que empieza el más cercano). null si no es ninguno (el dibujo no lo trae).
 * Pura: la usa `loQueLesQueda` solo cuando la venta no le serviría (`ventaLeSirve`).
 */
export type PorQueNoSirve = { tipo: 'ilimitado'; porDia: number } | { tipo: 'pausa' } | { tipo: 'empieza'; desde: string };

export function porQueNoSirve(pkgs: PackageView[], fecha: string, hoy: string, rules: Pick<BookingRules, 'ilimitadoPorDia'>): PorQueNoSirve | null {
  const vigentes = pkgs.filter((p) => p.expiresOn >= hoy && (p.classes === null || p.balance > 0));
  if (vigentes.some((p) => p.classes === null && coversDate(p, fecha))) return { tipo: 'ilimitado', porDia: rules.ilimitadoPorDia };
  if (vigentes.some((p) => p.startsOn <= fecha && fecha <= p.expiresOn && p.pauses.some((x) => x.from <= fecha && fecha <= x.to))) return { tipo: 'pausa' };
  const despues = vigentes.filter((p) => p.startsOn > fecha).map((p) => p.startsOn).sort();
  return despues.length > 0 ? { tipo: 'empieza', desde: despues[0] } : null;
}

/**
 * Regla 7: toma, en orden, cada lugar que se le ofreció (`holdDates`, las fechas de esas clases en el orden en que
 * empiezan) como si fuera una reserva: le resta una clase al paquete que usaría (`pickPackage`), o le gasta el día al
 * Ilimitado. Después de cada una, la fila se acomoda con `filaFechas` (regla 1), como lo hace `acomodarFila` después de
 * cada reserva: si a uno se le acaban las clases, los que esperan detrás (toda la fila, no solo el siguiente) se
 * adelantan (revisión, menor 3). Una oferta que de todos modos no podría tomar no aparta nada (`packageId` null).
 * `usedByDate` es `usedThatDay` por fecha; `bookedDates`, las fechas de las clases reservadas de cada paquete en fila
 * (`fechasEnFila`); cada oferta que tomaría un paquete en fila se le suma. No cambia lo que recibe.
 */
function tomarApartados(
  packages: PackageView[],
  usedByDate: Record<string, Record<string, number>>,
  holdDates: string[],
  rules: Pick<BookingRules, 'ilimitadoPorDia'>,
  today: string,
  bookedDates: Record<string, string[]>,
): { pkgs: PackageView[]; used: Record<string, Record<string, number>>; apartados: { date: string; packageId: string | null }[] } {
  const pkgs = packages.map((p) => ({ ...p }));
  const used: Record<string, Record<string, number>> = Object.fromEntries(Object.entries(usedByDate).map(([d, u]) => [d, { ...u }]));
  const booked: Record<string, string[]> = Object.fromEntries(Object.entries(bookedDates).map(([id, ds]) => [id, [...ds]]));
  const apartados: { date: string; packageId: string | null }[] = [];
  for (const d of holdDates) {
    const p = pickPackage(pkgs, d, used[d] ?? {}, rules);
    apartados.push({ date: d, packageId: p?.id ?? null });
    if (!p) continue;
    if (p.classes === null) used[d] = { ...used[d], [p.id]: (used[d]?.[p.id] ?? 0) + 1 };
    else p.balance -= 1;
    if (enFila(p, today)) (booked[p.id] ??= []).push(d);
    for (const f of filaFechas(pkgs, today, booked)) {
      const q = pkgs.find((x) => x.id === f.id);
      if (!q) continue;
      q.startsOn = f.startsOn;
      q.expiresOn = f.expiresOn;
    }
  }
  return { pkgs, used, apartados };
}

/**
 * Regla 7, con lo que ya tiene apartado: el paquete con el que tomaría una clase de `date` si antes tomara
 * cada lugar que se le ofreció en otras clases (`tomarApartados`).
 */
export function pickPackageAfterHolds(
  packages: PackageView[],
  date: string,
  usedByDate: Record<string, Record<string, number>>,
  holdDates: string[],
  rules: Pick<BookingRules, 'ilimitadoPorDia'>,
  today: string,
  bookedDates: Record<string, string[]> = {},
): PackageView | null {
  const { pkgs, used } = tomarApartados(packages, usedByDate, holdDates, rules, today, bookedDates);
  return pickPackage(pkgs, date, used[date] ?? {}, rules);
}

/**
 * Regla 7: a qué paquete se le cuenta cada lugar que se le ofreció, con el mismo reparto que `pickPackageAfterHolds`
 * (en el orden en que empiezan las clases; null si ninguno le alcanza). Lo usa el tope de «Quitar la pausa»
 * (`topeAlQuitar`): un lugar apartado con un paquete cuenta como una clase suya.
 */
export function apartadosPorPaquete(
  packages: PackageView[],
  usedByDate: Record<string, Record<string, number>>,
  holdDates: string[],
  rules: Pick<BookingRules, 'ilimitadoPorDia'>,
  today: string,
  bookedDates: Record<string, string[]> = {},
): { date: string; packageId: string | null }[] {
  return tomarApartados(packages, usedByDate, holdDates, rules, today, bookedDates).apartados;
}

/**
 * Regla 1 con el tope de «Quitar la pausa» (decidido por el usuario el 2026-12-04): el vencimiento más temprano que
 * puede tener `leaderId` sin que un lugar apartado a un paquete en fila detrás de él (directo o a través de otro, por
 * `followsId`) quede fuera cuando `acomodarFila` recorra la fila. Usa la misma cuenta: `filaFechas` con las clases
 * reservadas de la fila (`bookedDates`, que ya la detienen; las ofertas no). Prueba día por día hacia atrás desde su
 * vencimiento de ahora, sin bajar de hoy, y se queda con el último que todavía los cubre a todos: así cualquier
 * vencimiento entre ese y el de ahora también los cubre. Solo cuida los que la fila cubre con el vencimiento de ahora:
 * uno que ni así queda cubierto no se puede cuidar y no les quita el tope a los demás. null si no queda ninguno.
 */
export function topeFila(
  packages: PackageView[],
  leaderId: string,
  apartados: { date: string; packageId: string | null }[],
  today: string,
  bookedDates: Record<string, string[]> = {},
): string | null {
  const byId = new Map(packages.map((p) => [p.id, p]));
  const leader = byId.get(leaderId);
  if (!leader) return null;
  const detras = (id: string): boolean => {
    const seen = new Set<string>();
    for (let p = byId.get(id); p?.followsId && !seen.has(p.id); p = byId.get(p.followsId)) {
      seen.add(p.id);
      if (p.followsId === leaderId) return true;
    }
    return false;
  };
  const suyos = apartados.filter((a): a is { date: string; packageId: string } => {
    const p = a.packageId ? byId.get(a.packageId) : undefined;
    return !!p && enFila(p, today) && detras(p.id);
  });
  const cubiertos = (expiresOn: string, lugares: typeof suyos) => {
    const view = packages.map((p) => (p.id === leaderId ? { ...p, expiresOn } : p));
    const fechas = filaFechas(view, today, bookedDates);
    return lugares.filter((a) => {
      const f = fechas.find((x) => x.id === a.packageId) ?? byId.get(a.packageId)!;
      return f.startsOn <= a.date && a.date <= f.expiresOn;
    });
  };
  // Uno que la fila no cubre ni con la pausa puesta no se puede cuidar, pero no le quita el tope a los demás.
  const cuidar = cubiertos(leader.expiresOn, suyos);
  if (cuidar.length === 0) return null;
  let tope = leader.expiresOn;
  while (tope > today && cubiertos(addDays(tope, -1), cuidar).length === cuidar.length) tope = addDays(tope, -1);
  return tope;
}

export type BookingWindow ='abierta' | 'aun_no' | 'cerrada';

/** La reserva ya se cerró: empezó la clase o faltan menos de `cierraMinutos` (regla 3). Vale para la alumna y el equipo. */
export function reservaCerrada(startsAt: Date, now: Date, rules: Pick<BookingRules, 'cierraMinutos'>): boolean {
  return now.getTime() >= startsAt.getTime() - rules.cierraMinutos * MIN;
}

/**
 * La alumna ve ese día (de Cancún) en el horario y lo puede reservar: de hoy a hoy + `abreDias` días de calendario, más
 * los días que el equipo abrió antes (`abiertos`, de `diasAbiertos`; D-35), aunque queden días sin abrir en medio. Vive
 * aquí, y `dias-abiertos.ts` la vuelve a exportar, porque este módulo llega a pantallas de la alumna y no lee la base.
 */
export function veLaAlumna(fecha: string, today: string, rules: Pick<BookingRules, 'abreDias'>, abiertos: ReadonlySet<string>): boolean {
  return daysBetween(today, fecha) <= rules.abreDias || abiertos.has(fecha);
}

/**
 * La alumna ve esa clase y la puede reservar (crítica 1, F1; spec §4): si ve su día (`veLaAlumna`) o si la clase se abrió
 * sola (`abierta_sola_at`, `abrirClaseSola`). De un día que no ve, solo ve las que se abrieron solas. Lo que habla del día
 * entero (abrir días, «Abrir ya», el horario de siempre) sigue con `veLaAlumna`.
 */
export function claseVisible(fecha: string, today: string, rules: Pick<BookingRules, 'abreDias'>, abiertos: ReadonlySet<string>, abiertaSola: boolean): boolean {
  return veLaAlumna(fecha, today, rules, abiertos) || abiertaSola;
}

/**
 * Regla 3, como la ve la alumna: se abre cuando ve esa clase (`claseVisible`: su día, o la clase abierta sola) y se cierra
 * `cierraMinutos` antes de empezar. El equipo reserva también en `aun_no` (`assertBookable` con `equipo`); lo cerrado está
 * cerrado para todos. `abiertaSola`: la de la clase (`abiertaSolaAt !== null`); sin ella, como antes.
 */
export function bookingWindow(
  startsAt: Date,
  now: Date,
  rules: Pick<BookingRules, 'abreDias' | 'cierraMinutos'>,
  abiertos: ReadonlySet<string>,
  abiertaSola = false,
): BookingWindow {
  if (reservaCerrada(startsAt, now, rules)) return 'cerrada';
  return claseVisible(studioDate(startsAt), studioDate(now), rules, abiertos, abiertaSola) ? 'abierta' : 'aun_no';
}

type ConFecha = Pick<BookingRules, 'cancelarHoras' | 'valeDesde'>;

/**
 * Las horas de «cancela sin perder su clase» que valen en un momento (tarea 2b de venta). Con un cambio programado
 * (`valeDesde.cancelarHoras`), antes de su día valen las de antes; desde las 00:00 de Cancún de ese día, las nuevas.
 */
export function cancelarHorasEn(rules: ConFecha, momento: Date): number {
  const c = rules.valeDesde.cancelarHoras;
  return c && studioDate(momento) < c.dia ? c.antes : rules.cancelarHoras;
}

/**
 * Hasta qué instante (incluido) cancelar regresa la clase, con la regla de cada momento (lo mismo que `cancelKind`).
 * Sin cambio programado, N horas antes. Con uno: si el límite con las horas nuevas cae desde el día del cambio, ese; si
 * no, el de las horas de antes, y nunca después de las 23:59:59.999 del día anterior (a las 00:00 valen las nuevas y
 * con ellas ya es tarde).
 */
export function limiteSinCosto(startsAt: Date, rules: ConFecha): Date {
  const nueva = startsAt.getTime() - rules.cancelarHoras * HOUR;
  const c = rules.valeDesde.cancelarHoras;
  if (!c) return new Date(nueva);
  const cambio = studioInstant(c.dia, '00:00').getTime();
  if (nueva >= cambio) return new Date(nueva);
  return new Date(Math.min(startsAt.getTime() - c.antes * HOUR, cambio - 1));
}

/**
 * Las horas que dice la nota de una clase («Cancela sin costo hasta N horas antes»): las de antes si su límite con
 * ellas cae antes del cambio; si no, las nuevas. En el borde (una clase de la mañana del día del cambio) dice las
 * nuevas: menos tiempo del que tiene, nunca más.
 */
export function cancelarHorasDeLaClase(startsAt: Date, rules: ConFecha): number {
  const c = rules.valeDesde.cancelarHoras;
  if (!c) return rules.cancelarHoras;
  return startsAt.getTime() - c.antes * HOUR < studioInstant(c.dia, '00:00').getTime() ? c.antes : rules.cancelarHoras;
}

export type CancelKind = 'a_tiempo' | 'tarde' | 'ya_empezo';

/**
 * Regla 4: a tiempo hasta N horas antes (incluida esa hora exacta); después, tarde. N es la que vale en `now`
 * (`cancelarHorasEn`: un cambio programado vale desde las 00:00 de su día). Si el estudio movió la clase después de que
 * reservó, siempre a tiempo hasta que empieza (2026-11-25, «mover una clase»).
 */
export function cancelKind(startsAt: Date, now: Date, rules: ConFecha, movidaDespues = false): CancelKind {
  const left = startsAt.getTime() - now.getTime();
  if (left <= 0) return 'ya_empezo';
  if (movidaDespues) return 'a_tiempo';
  return left >= cancelarHorasEn(rules, now) * HOUR ? 'a_tiempo' : 'tarde';
}

/** El estudio movió la clase después de que se hizo esta reserva: la puede cancelar o cambiar sin costo (`cancelKind`). */
export const movidaDespues = (cls: { movedAt: Date | null }, b: { createdAt: Date }): boolean =>
  cls.movedAt !== null && b.createdAt.getTime() < cls.movedAt.getTime();

/** Regla 7: un lugar libre se ofrece a la lista de espera mientras falten más de N minutos. */
export function canOffer(startsAt: Date, now: Date, rules: Pick<BookingRules, 'esperaDejaDeOfrecerMinutos'>): boolean {
  return startsAt.getTime() - now.getTime() > rules.esperaDejaDeOfrecerMinutos * MIN;
}

/**
 * Regla 7, con lo decidido el 2026-12-02 (2e-espera, lectura 17): por turnos mientras falten más de
 * `esperaDejaDeOfrecerMinutos`; después, o siempre con `esperaSinTurnos`, el lugar que se libera es para todas.
 */
export function modoEspera(startsAt: Date, now: Date, rules: Pick<BookingRules, 'esperaDejaDeOfrecerMinutos' | 'esperaSinTurnos'>): 'turnos' | 'todas' {
  return !rules.esperaSinTurnos && canOffer(startsAt, now, rules) ? 'turnos' : 'todas';
}

/**
 * Regla 7: hasta cuándo dura un lugar apartado que se ofrece a `now`: `esperaMinutosOferta`, pero nunca más allá del
 * cierre de la reserva (`cierraMinutos` antes de la clase; con 0, la hora en que empieza). Decidido por el usuario el
 * 2026-12-05 (casos de Fable del 2e-espera, ROMPE 1, opción b): con la reserva cerrada nadie toma lugar, tampoco el apartado.
 */
export function finOferta(startsAt: Date, now: Date, rules: Pick<BookingRules, 'esperaMinutosOferta' | 'cierraMinutos'>): Date {
  return new Date(Math.min(now.getTime() + rules.esperaMinutosOferta * MIN, startsAt.getTime() - rules.cierraMinutos * MIN));
}

/**
 * Regla 11: el reformer que se le propone. El que más ha usado si está libre; si no, el libre más
 * cercano a ese. La primera vez, el libre más cercano al centro del salón.
 * `inService` son todos los reformers en servicio (libres u ocupados): de ahí sale el centro.
 */
export function suggestReformer(free: number[], timesUsed: Record<number, number>, inService: number[]): number | null {
  if (free.length === 0) return null;
  const nearest = (target: number) => [...free].sort((a, b) => Math.abs(a - target) - Math.abs(b - target) || a - b)[0];
  const used = Object.entries(timesUsed)
    .map(([n, c]) => [Number(n), c] as const)
    .filter(([, c]) => c > 0)
    .sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  if (used.length > 0) return nearest(used[0][0]);
  const sorted = [...inService].sort((a, b) => a - b);
  return nearest(sorted.length > 0 ? sorted[Math.floor((sorted.length - 1) / 2)] : free[0]);
}

/** Un paquete que todavía no empieza no se congela (el texto de Congelar, `loadCongelar`). */
export const NO_EMPIEZA = 'Tu paquete todavía no empieza: lo puedes congelar cuando empiece.';

/**
 * Regla 8: por qué no se puede pedir esta pausa, o null si sí se puede. Los días cuentan los dos extremos.
 * `usada`: ese paquete ya tuvo una pausa aceptada, aunque la haya quitado (una por paquete, H1).
 * `enFila`: el paquete espera en fila y todavía no empieza (regla 1).
 * Un paquete que todavía no empieza (en fila o con fecha de inicio por venir) no se congela: lo dice igual que Congelar
 * (decidido por el usuario el 2026-12-05; antes se aceptaba si la pausa empezaba el día que empieza).
 */
export function freezeProblem(
  p: { pkg: Pick<PackageView, 'startsOn' | 'expiresOn' | 'pauses'>; from: string; to: string; today: string; usedDays: number; hasOpen: boolean; usada: boolean; enFila: boolean },
  rules: Pick<BookingRules, 'pausaDiasMax'>,
): string | null {
  if (p.hasOpen) return 'Ya tienes una solicitud en revisión.';
  if (p.usada) return 'Ya usaste la pausa de este paquete.';
  if (p.pkg.expiresOn < p.today) return 'Tu paquete ya venció, así que no se puede pausar.';
  if (p.enFila || p.pkg.startsOn > p.today) return NO_EMPIEZA;
  if (p.from < p.pkg.startsOn) return 'Tu pausa tiene que empezar cuando ya empezó tu paquete.';
  if (p.to < p.from) return 'Revisa las fechas: el último día va después del primero.';
  if (p.from < p.today) return 'Elige fechas de hoy en adelante.';
  if (p.from > p.pkg.expiresOn) return 'La pausa tiene que empezar a más tardar el día que vence tu paquete.';
  if (p.pkg.pauses.some((x) => x.from <= p.to && p.from <= x.to)) return 'Esas fechas se cruzan con otra pausa de este paquete.';
  const left = rules.pausaDiasMax - p.usedDays;
  if (left <= 0) return `Ya usaste tus ${rules.pausaDiasMax} días de pausa.`;
  if (daysBetween(p.from, p.to) + 1 > left) return left === rules.pausaDiasMax ? `Puedes pausar hasta ${rules.pausaDiasMax} días.` : `Te quedan ${left} días de pausa en este paquete.`;
  return null;
}

/**
 * «Quitar la pausa» (regla 8): lo que pasaría si la quita hoy. Si no ha empezado (o empieza hoy) se quita entera;
 * si ya empezó, termina ayer y regresan los días de hoy al último. El vencimiento se recorre de regreso esos días.
 * Si ya terminó, no regresa nada. Puro: lo usan `liftFreeze` y Mis clases (`venceSiQuita`), las dos con el mismo
 * `tope` (`topeAlQuitar`), para que la ventana diga la fecha que de verdad queda.
 * El tope (decidido por el usuario el 2026-12-04): el vencimiento nuevo nunca queda antes de `tope`, la fecha de su
 * última clase en pie con ese paquete o del último lugar que la lista de espera le aparta con él, para que ninguna
 * reservada quede después del vencimiento y pueda tomar el lugar ofrecido (como la fila, regla 1).
 * Solo frena el regreso: nunca vence más tarde que con la pausa puesta. `dias` son los días de pausa que se quitan;
 * con el tope el vencimiento puede regresar menos.
 */
export function liftPreview(
  pkg: Pick<PackageView, 'expiresOn'>,
  pause: { from: string; to: string },
  today: string,
  tope: string | null = null,
): { newExpiry: string; dias: number; entera: boolean } {
  const entera = pause.from >= today;
  const dias = entera ? spanDays(pause.from, pause.to) : Math.max(0, spanDays(today, pause.to));
  let newExpiry = addDays(pkg.expiresOn, -dias);
  if (tope && tope > newExpiry) newExpiry = tope < pkg.expiresOn ? tope : pkg.expiresOn;
  return { newExpiry, dias, entera };
}

/**
 * Regla 8, al aceptar: por qué ya no se puede aceptar esta pausa, o null. `span` es `effectiveSpan` (desde hoy si ya
 * empezó). La usan `resolveFreeze`, que la vuelve a revisar con la alumna bloqueada, y el panel, para decirlo antes.
 * `usada`: el paquete ya tuvo una pausa aceptada, aunque la haya quitado (H1). `requestFreeze` ya no deja pedir otra;
 * esto es la defensa para una solicitud que quedó en revisión de antes.
 */
export function acceptProblem(
  pkg: Pick<PackageView, 'startsOn' | 'expiresOn' | 'pauses'> & { usada?: boolean },
  span: { from: string; to: string },
  today: string,
  rules: Pick<BookingRules, 'pausaDiasMax'>,
): string | null {
  if (pkg.usada) return 'Ese paquete ya usó su pausa.';
  // Uno que todavía no empieza no se congela (2026-12-05): p. ej. uno que volvió a esperar en fila después de pedirla.
  if (pkg.startsOn > today) return 'Ese paquete todavía no empieza.';
  if (span.to < today) return 'Esas fechas ya pasaron.';
  if (span.from > pkg.expiresOn) return 'Ese paquete ya venció.';
  if (pausedDays(pkg) + spanDays(span.from, span.to) > rules.pausaDiasMax) return `Con esta pausa pasaría de ${rules.pausaDiasMax} días.`;
  if (pkg.pauses.some((x) => x.from <= span.to && span.from <= x.to)) return 'Esas fechas se cruzan con otra pausa de este paquete.';
  return null;
}

/** Regla 12: las metas que se alcanzan al pasar de `before` a `after` clases tomadas. */
export function milestonesReached(before: number, after: number, metas: number[]): number[] {
  return metas.filter((m) => m > before && m <= after).sort((a, b) => a - b);
}
