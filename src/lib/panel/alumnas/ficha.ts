import { addDays, dayLabelShort, timeLabel, weekdayOf } from '@/lib/booking/time';
import type { Circulo, ClaseFicha, Ficha } from '@/lib/equipo/ficha';
import { textoDeSalud } from '@/lib/panel/clases/clase';
import { displayPhone } from '@/lib/phone';

/*
 * Lo que decide la ficha de una alumna (spec del panel, parte 1, sección 7; dibujo del bloque 2, `ficha-cel` y `ficha-pc`).
 * Puro: la vista solo pinta lo que sale de aquí.
 */

/** Cuántas clases enseña «Sus clases» antes de «Ver las N» (`p2-linea.js:185`: `modo === 'pag' ? 0 : 4`). */
export const CLASES_A_LA_VISTA = 4;
/** Copia de `PASADAS_MAX` (`src/lib/equipo/ficha.ts`, que lee la base): cuántas pasadas trae la ficha. Prueba de igualdad. */
export const PASADAS_A_LA_VISTA = 20;
/**
 * Lo más ancho de un renglón de círculos: el del dibujo con 16 (`p2-linea.js:130`). 8 × 30 + 7 × 6 = 282 px: cabe en la
 * tarjeta a 390 (302 por dentro) y en la columna de computadora (324).
 */
export const CIRCULOS_POR_RENGLON = 8;
/** Con más clases que estas (más de tres renglones), la barra del dibujo (`barra2`, `.b2-ba.gr`) en lugar de los círculos. */
export const CIRCULOS_MAX = 24;

/** Las tres secciones, en el orden del dibujo (`partesF`, `p2-linea.js:180-183`). El resumen de «Lo que ha pasado» es propuesta. */
export const SECCIONES_FICHA = [
  { clave: 'clases', titulo: 'Sus clases' },
  { clave: 'historial', titulo: 'Lo que ha pasado', resumen: 'Ventas, devoluciones y ajustes' },
  { clave: 'datos', titulo: 'Sus datos', resumen: 'Celular, correo y cumpleaños' },
] as const;
export type SeccionFicha = (typeof SECCIONES_FICHA)[number]['clave'];

const DIAS_LARGOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/**
 * «jueves 31 de diciembre»: la fecha del renglón del paquete como la escribe el dibujo (`fl`, `p2-linea.js:12`: «Vence el
 * lunes 14 de diciembre»). El plan decía «31 dic»; manda el dibujo.
 */
export function fechaLarga(date: string): string {
  const [, m, d] = date.split('-').map(Number);
  return `${DIAS_LARGOS[weekdayOf(date)]} ${d} de ${MESES_LARGOS[m - 1]}`;
}

export type AccionDeFicha = { clave: 'reservar' | 'vender' | 'ajustar'; texto: 'Reservarle' | 'Vender paquete' | 'Ajustar'; packageId: string | null };

/**
 * Las acciones en círculos (`accF`, `p2-linea.js:142-145`), cada una con su permiso (spec 7): Reservarle con
 * `reservas.alumnas`, Vender paquete con `paquetes.vender` o `paquetes.cortesia` (la cortesía también se «vende», a $0),
 * Ajustar con `saldo.ajustar` y algo que ajustar: el paquete que usa o, si no tiene, el primero por empezar (uno en fila no
 * se ajusta: `Ficha.enFila`). Con un Ilimitado también (solo su fecha: dibujo de lo apartado, grupo F, `f-ilim`, aprobado
 * el 2026-12-12).
 */
export function accionesDeFicha(f: Pick<Ficha, 'puede' | 'paquete' | 'porEmpezar'>): AccionDeFicha[] {
  const r: AccionDeFicha[] = [];
  if (f.puede.reservar) r.push({ clave: 'reservar', texto: 'Reservarle', packageId: null });
  if (f.puede.vender || f.puede.cortesia) r.push({ clave: 'vender', texto: 'Vender paquete', packageId: null });
  const aAjustar = f.paquete ?? f.porEmpezar[0] ?? null;
  if (f.puede.ajustar && aAjustar) r.push({ clave: 'ajustar', texto: 'Ajustar', packageId: aAjustar.id });
  return r;
}

/**
 * «8:00 AM», «6:30 PM»: como el dibujo (`hr`, `libre-base.js:81`: siempre con los minutos, «Hoy, 9:00 AM») y como el resto de
 * la app (`timeLabel`). El plan decía «8 AM»; manda el dibujo.
 */
export function horaCorta(time: string): string {
  return timeLabel(time);
}

/** «Hoy, 8:00 AM», «Mañana, 6:00 PM», «Vie 4 dic, 8:00 AM» (`cu`, `p2-linea.js:14`). */
export function cuandoEs(localDate: string, time: string, hoy: string): string {
  const dia = localDate === hoy ? 'Hoy' : localDate === addDays(hoy, 1) ? 'Mañana' : dayLabelShort(localDate);
  return `${dia}, ${horaCorta(time)}`;
}

export type EstadoDeClase = 'reservada' | 'llego' | 'falto' | 'tarde' | 'regresada';
/** `EST2`, `p2-linea.js:118`. */
export const ESTADO_TEXTO: Record<EstadoDeClase, string> = {
  reservada: 'Reservada',
  llego: 'Llegó',
  falto: 'Faltó',
  tarde: 'Canceló tarde',
  regresada: 'Se la regresaron',
};
export type RenglonDeClase = { bookingId: string; estado: EstadoDeClase; titulo: string; detalle: string; boton: 'cambiar' | 'devolver' | null };

/** Los dos permisos de devolver de quien mira (`Ficha['puede']`). */
export type PuedeDevolver = Pick<Ficha['puede'], 'devolver' | 'devolverVencido'>;
const NADIE: PuedeDevolver = { devolver: false, devolverVencido: false };

/**
 * Se ofrece «Devolver»: si el servidor dice que se puede (`puedeDevolver`: el permiso, que se perdió, que no se devolvió,
 * que no es Ilimitado y, vencido, `devolverVencido`), o si se perdió con el paquete vencido y quien mira tiene `devolver`
 * pero no `devolverVencido` (Recepción): la hoja de la 10 abre entonces el aviso «Pídele a Gerencia que se la devuelva»
 * (dibujo `devven`). Es la regla de la tarea 10 (`queDevolver`, que vive allá y va después).
 */
export function ofreceDevolver(
  c: { perdida: boolean; devuelta: boolean; vencido: boolean; puedeDevolver: boolean; delIlimitado: boolean },
  puede: PuedeDevolver,
): boolean {
  if (c.puedeDevolver) return true;
  // Del Ilimitado ni Gerencia la devuelve (`ILIMITADO`, saldo.ts): no se ofrece un aviso que mande a pedírsela.
  return puede.devolver && !puede.devolverVencido && c.perdida && !c.devuelta && c.vencido && !c.delIlimitado;
}

/**
 * Un renglón de «Sus clases» (`secClases`, `p2-linea.js:146-153`). El servidor ya decide si se puede cambiar
 * (`puedeCambiar`, la regla de `moveBooking`) o devolver (`puedeDevolver`); `ofreceDevolver` suma el caso de Recepción
 * con el paquete vencido (salvo el del Ilimitado: `delIlimitado`, que la ficha trae por clase, tarea 1). Sin `puede`,
 * nadie tiene permiso. La reservada lleva «Con Cami · lugar 2», como el dibujo (`reformerNumber`, tarea 1); las demás,
 * sin lugar. La coach, con su nombre corto (`coachVista.short`, de `coachShortName`): `coach` es el completo.
 */
export function renglonDeClase(c: ClaseFicha, hoy: string, puede: PuedeDevolver = NADIE): RenglonDeClase {
  const estado: EstadoDeClase = c.devuelta
    ? 'regresada'
    : c.status === 'reservada'
      ? 'reservada'
      : c.status === 'tomada'
        ? 'llego'
        : c.status === 'falta'
          ? 'falto'
          : 'tarde';
  const coach = c.coachVista.short;
  const detalle = estado === 'reservada' ? `Con ${coach} · lugar ${c.reformerNumber}` : `${ESTADO_TEXTO[estado]} · con ${coach}`;
  const perdida = estado === 'falto' || estado === 'tarde';
  const devolver = ofreceDevolver({ perdida, devuelta: c.devuelta, vencido: c.paqueteVencido, puedeDevolver: c.puedeDevolver, delIlimitado: c.delIlimitado }, puede);
  const boton = estado === 'reservada' && c.puedeCambiar ? 'cambiar' : perdida && devolver ? 'devolver' : null;
  return { bookingId: c.bookingId, estado, titulo: cuandoEs(c.localDate, c.time, hoy), detalle, boton };
}

/** Las que vienen (de la más cercana) y luego las pasadas (de la más reciente): el orden en que ya llegan del servidor. */
export function clasesDeLaFicha(clases: Ficha['clases']): ClaseFicha[] {
  return [...clases.proximas, ...clases.pasadas];
}

/** El renglón chico de «Sus clases» cerrada (`partesF`, `p2-linea.js:182`). Las pasadas se cortan en 20: «20 o más». */
export function resumenDeClases(clases: Ficha['clases']): string {
  const px = clases.proximas.length;
  const ya = clases.pasadas.length;
  if (px + ya === 0) return 'Todavía no reserva';
  const pasadas = ya >= PASADAS_A_LA_VISTA ? `${PASADAS_A_LA_VISTA} o más pasadas` : `${ya} ${ya === 1 ? 'pasada' : 'pasadas'}`;
  return `${px ? `${px} por venir` : 'Ninguna por venir'} · ${pasadas}`;
}

export type CirculoDeFicha = { estado: Circulo['estado']; bookingId: string | null; tocable: boolean; etiqueta: string };
/**
 * La leyenda bajo los círculos: `tocar`, «Clase perdida: tócala para devolvérsela.» (hay una que se toca); `quieta`, solo
 * «Clase perdida» con la ✕ apagada (hay perdidas y ninguna se toca: quien mira no puede devolver; apartados A, punto 1,
 * aprobado el 2026-12-12); `null`, sin perdidas o sin círculos.
 */
export type LeyendaDeCirculos = 'tocar' | 'quieta' | null;
/**
 * `barra`: con más de `CIRCULOS_MAX` clases, cuánto le queda (de 0 a 100) para la barra del dibujo (el Ilimitado, llena); entonces `circulos`
 * va vacío. `null` con círculos o sin paquete.
 */
export type PaqueteDeFicha = { etiqueta: string; titulo: string; sub: string | null; circulos: CirculoDeFicha[]; columnas: number; leyenda: LeyendaDeCirculos; barra: number | null };

/**
 * «8 clases +4», «8 clases −2» (apartados A, punto 3, aprobado el 2026-12-12): los círculos son las que ha usado más las que
 * le quedan; si no dan las que trae el paquete, la diferencia es lo que le ajustaron, con su signo (el de «Lo que ha
 * pasado»). Sin círculos que contar (vencido, Ilimitado), solo el nombre.
 */
function nombreConAjuste(nombre: string, classes: number | null, cuantos: number | null): string {
  if (classes === null || cuantos === null) return nombre;
  const d = cuantos - classes;
  return d > 0 ? `${nombre} +${d}` : d < 0 ? `${nombre} −${-d}` : nombre;
}

/**
 * Hasta 8, un renglón; con más, los renglones justos de hasta 8, parejos: 16 da dos de 8, como el dibujo
 * (`p2-linea.js:130`: `P.c > 8 ? P.c / 2 : P.c`); 20, tres de 7; 24, tres de 8. Nunca más de 8 columnas.
 */
export function columnasDeCirculos(n: number): number {
  if (n <= CIRCULOS_POR_RENGLON) return n;
  return Math.ceil(n / Math.ceil(n / CIRCULOS_POR_RENGLON));
}

const aCirculo = (c: Circulo, vencido: boolean, puede: PuedeDevolver, pasadas: ReadonlyMap<string, ClaseFicha>, hoy: string): CirculoDeFicha => {
  if (c.estado === 'queda') return { estado: 'queda', bookingId: null, tocable: false, etiqueta: 'Le queda' };
  if (c.estado !== 'perdida') return { estado: c.estado, bookingId: c.bookingId, tocable: false, etiqueta: c.estado === 'tomada' ? 'Tomada' : 'Reservada' };
  // El círculo perdido no sabe si ya se devolvió: el servidor solo lo marca `perdida` mientras no (`ficha.ts:19-23`).
  // El Ilimitado no trae círculos (`ficha.ts`): todo círculo perdido es de un paquete con clases.
  const tocable = ofreceDevolver({ perdida: true, devuelta: false, vencido, puedeDevolver: c.puedeDevolver, delIlimitado: false }, puede);
  // Cada perdida dice cuándo fue, para no tener varios botones con el mismo nombre (dibujo: «Faltó: Mar 3 dic, 8:00.
  // Devolvérsela», `p2-linea.js:128`). La fecha sale de «Sus clases» (las últimas 20 pasadas); si es más vieja, sin fecha.
  // El nombre empieza igual que antes: la tarea 15 lo busca por «Clase perdida. Devolvérsela».
  const cl = pasadas.get(c.bookingId);
  const cuando = cl ? ` (${cl.status === 'falta' ? 'Faltó' : 'Canceló tarde'}: ${cuandoEs(cl.localDate, cl.time, hoy)})` : '';
  return { estado: 'perdida', bookingId: c.bookingId, tocable, etiqueta: `${tocable ? 'Clase perdida. Devolvérsela' : 'Clase perdida'}${cuando}` };
};

/**
 * La tarjeta del paquete (`paqC`, `p2-linea.js:133-137`; círculos `circ2`, 123-131). El servidor ya armó los círculos
 * (`Ficha.paquete.circulos`): vencido no trae los que quedaban; el Ilimitado no trae ninguno. «En pausa» sale de la seña
 * (`Ficha.sena`), que es una sola: si le toca otra antes, se ve esa. El tope por día del Ilimitado es el del ajuste
 * (`reglas.ilimitadoPorDia`, tarea 1). Con más de `CIRCULOS_MAX` clases, la barra (`barra2`): lo que le queda de las
 * que trae; las perdidas se devuelven desde «Sus clases». `clases` (opcional) da la fecha de cada perdida.
 * Sin paquete (apartados A, aprobado el 2026-12-12; `a-sin` y `a-fila`, fila «solo»): con uno por empezar, ese en grande
 * («Por empezar», sus círculos y «Desde el lunes 5 de enero»); sin ninguno, «Aún sin paquete», sin círculos ni renglón.
 */
export function paqueteDeLaFicha(
  f: Pick<Ficha, 'paquete' | 'sena' | 'reglas'> & { porEmpezar?: Ficha['porEmpezar']; clases?: Ficha['clases']; puede?: PuedeDevolver },
  hoy: string,
): PaqueteDeFicha {
  const p = f.paquete;
  if (!p) return sinPaqueteHoy(f.porEmpezar?.[0] ?? null, f.puede ?? NADIE, f.clases, hoy);
  const ilimitado = p.classes === null;
  const porDia = f.reglas.ilimitadoPorDia;
  const titulo =
    f.sena?.tipo === 'en_pausa'
      ? 'En pausa'
      : p.vencido
        ? 'Se le venció'
        : ilimitado
          ? 'Sin tope de clases'
          : p.quedan
            ? p.quedan === 1
              ? 'Le queda 1'
              : `Le quedan ${p.quedan}`
            : 'Sin clases';
  const sub = p.vencido
    ? `Venció el ${fechaLarga(p.expiresOn)}`
    : p.expiresOn === hoy
      ? 'Vence hoy'
      : ilimitado
        ? `${porDia === 1 ? 'Una clase' : `${porDia} clases`} por día · hasta el ${fechaLarga(p.expiresOn)}`
        : `Vence el ${fechaLarga(p.expiresOn)}`;
  const cuantos = !p.vencido && p.circulos.length > 0 ? p.circulos.length : null;
  const etiqueta = `Su paquete · ${nombreConAjuste(p.name, p.classes, cuantos)}`;
  if (p.circulos.length > CIRCULOS_MAX) {
    // Los círculos son las usadas más las que quedan: la barra es la parte que le queda (vencido, 0).
    const barra = Math.round(((p.quedan ?? 0) / p.circulos.length) * 100);
    return { etiqueta, titulo, sub, circulos: [], columnas: 0, leyenda: null, barra };
  }
  if (ilimitado) {
    // El Ilimitado no trae círculos: la barra del dibujo, llena (`barra2`, `pct`, p2-linea.js:47-48: 100; vencido y sin
    // pausa, 0). Decidido por el usuario el 2026-12-11.
    const barra = p.vencido && f.sena?.tipo !== 'en_pausa' ? 0 : 100;
    return { etiqueta, titulo, sub, circulos: [], columnas: 0, leyenda: null, barra };
  }
  const pasadas = new Map((f.clases?.pasadas ?? []).map((c) => [c.bookingId, c] as const));
  const circulos = p.circulos.map((c) => aCirculo(c, p.vencido, f.puede ?? NADIE, pasadas, hoy));
  const leyenda: LeyendaDeCirculos = circulos.some((c) => c.tocable) ? 'tocar' : circulos.some((c) => c.estado === 'perdida') ? 'quieta' : null;
  return { etiqueta, titulo, sub, circulos, columnas: columnasDeCirculos(circulos.length), leyenda, barra: null };
}

/**
 * La tarjeta sin paquete que usa: el primero por empezar, o «Aún sin paquete» (apartados A: `a-fila` «solo» y `a-sin`).
 * Sus círculos son los del servidor, como los del que usa: una clase reservada en sus días ya se cargó a él (`coversDate`)
 * y sale «Reservada», no como un ajuste; el ±N del nombre es lo que le ajustaron (círculos contra lo que trae).
 */
function sinPaqueteHoy(q: Ficha['porEmpezar'][number] | null, puede: PuedeDevolver, clases: Ficha['clases'] | undefined, hoy: string): PaqueteDeFicha {
  if (!q) return { etiqueta: 'Su paquete', titulo: 'Aún sin paquete', sub: null, circulos: [], columnas: 0, leyenda: null, barra: null };
  const etiqueta = `Su paquete · ${nombreConAjuste(q.name, q.classes, q.classes === null ? null : q.circulos.length)}`;
  const base = { etiqueta, titulo: 'Por empezar', sub: `Desde el ${fechaLarga(q.startsOn)}`, leyenda: null };
  // El Ilimitado, la barra llena; con más de `CIRCULOS_MAX`, la parte que le queda, como el que usa.
  if (q.classes === null) return { ...base, circulos: [], columnas: 0, barra: 100 };
  if (q.circulos.length > CIRCULOS_MAX) return { ...base, circulos: [], columnas: 0, barra: Math.round(((q.quedan ?? 0) / q.circulos.length) * 100) };
  const pasadas = new Map((clases?.pasadas ?? []).map((c) => [c.bookingId, c] as const));
  const circulos = q.circulos.map((c) => aCirculo(c, false, puede, pasadas, hoy));
  const leyenda: LeyendaDeCirculos = circulos.some((c) => c.tocable) ? 'tocar' : circulos.some((c) => c.estado === 'perdida') ? 'quieta' : null;
  return { ...base, leyenda, circulos, columnas: columnasDeCirculos(circulos.length), barra: null };
}

/**
 * Un renglón de lo que espera o está por empezar; `id` es el del paquete (su clave: el mismo paquete puede ir dos veces).
 * `icono`: el boleto para lo que espera en fila, el calendario para lo que ya tiene su día (`a-fila`).
 */
export type LineaDeFila = { id: string; texto: string; icono: 'boleto' | 'calendario' };

/**
 * Lo que espera (`b2-cola`, `p2-linea.js:137`) y lo que está por empezar, un renglón por paquete (apartados A, punto 2,
 * aprobado el 2026-12-12): «Después sigue: …», «Luego sigue: …» y «Por empezar: 12 clases, desde el lunes 5 de enero.».
 * Con `paquete: null` el primero por empezar va en grande en la tarjeta (`paqueteDeLaFicha`): no se repite aquí.
 */
export function lineasDeFila(f: Pick<Ficha, 'enFila' | 'porEmpezar'> & { paquete?: Ficha['paquete'] }): LineaDeFila[] {
  const porEmpezar = f.paquete === null ? f.porEmpezar.slice(1) : f.porEmpezar;
  return [
    ...f.enFila.map((p, i): LineaDeFila => ({ id: p.id, icono: 'boleto', texto: i === 0 ? `Después sigue: ${p.name}. Empieza al acabarse este.` : `Luego sigue: ${p.name}.` })),
    ...porEmpezar.map((p): LineaDeFila => ({ id: p.id, icono: 'calendario', texto: `Por empezar: ${p.name}, desde el ${fechaLarga(p.startsOn)}.` })),
  ];
}

/**
 * «Alumna desde marzo», «Alumna desde marzo de 2025» (el año solo si no es el de `hoy`; decidido por el usuario el
 * 2026-12-11) o «Alumna desde hoy» (`cabF`, `p2-linea.js:140`), y con las clases que ha tomado (`Ficha.clasesTomadas`)
 * « · 24 clases» (sin ninguna, nada: el dibujo no dice «0 clases»). `memberSince` es 'YYYY-MM-DD'.
 */
export function alumnaDesde(memberSince: string | null, hoy: string, tomadas = 0): string | null {
  if (!memberSince) return null;
  const cuenta = tomadas > 0 ? ` · ${tomadas} ${tomadas === 1 ? 'clase' : 'clases'}` : '';
  if (memberSince >= hoy) return `Alumna desde hoy${cuenta}`;
  const [y, m] = memberSince.split('-').map(Number);
  return `Alumna desde ${MESES_LARGOS[m - 1]}${String(y) === hoy.slice(0, 4) ? '' : ` de ${y}`}${cuenta}`;
}

/* La seña de la cabecera es `senaDeAlumna` de la tarea 5 (`./sena`): la misma que la lista de la 6 (`marca2`, `p2-linea.js:37,45`). */

/**
 * Lo de salud de «Sus datos» (`secDatos`, `p2-linea.js:166-169`; lo pinta la tarea 8). Solo llega con `salud.ver_todas`
 * (`Ficha.salud`; `null` = sin el permiso); sin eso, nada. «Algo que cuidar · Nada, según lo que contestó» solo si contestó
 * las dos preguntas (`contesto`, tarea 1; respuesta del usuario del 2026-12-09); si no, ese «Nada» no sale, pero la lesión o
 * el embarazo que sí contestó se enseñan siempre (van antes de mirar `contesto`). Nunca va a `console`.
 * El contacto de emergencia llega con el nombre **o** el teléfono (`saludDe`, `dia.ts:187`; el que falta viene vacío):
 * se pinta lo que hay, y el teléfono como lo enseña la app (`displayPhone`).
 */
export function renglonesDeSalud(s: Ficha['salud']): { etiqueta: string; valor: string }[] {
  if (!s) return [];
  const cuidar = textoDeSalud(s) ?? (s.contesto ? 'Nada, según lo que contestó' : null);
  const r: { etiqueta: string; valor: string }[] = cuidar ? [{ etiqueta: 'Algo que cuidar', valor: cuidar }] : [];
  if (s.emergencia) {
    const { nombre, telefono } = s.emergencia;
    const valor = [nombre.trim(), telefono ? displayPhone(telefono) : ''].filter(Boolean).join(' · ');
    if (valor) r.push({ etiqueta: 'Si pasa algo, llamar a', valor });
  }
  return r;
}

/**
 * Los días que ofrece «Reservarle»: los que ve la alumna (contestado el 2026-12-09). De hoy a hoy + `abreDias`, la misma
 * cuenta que su horario (`veLaAlumna`, `src/lib/booking/decide.ts:412`: con el ajuste de arranque, 7, son ocho), más los
 * días que el equipo abrió antes (D-35, `Ficha.abiertos`), en orden. `hoy` es el de la ficha (`Ficha.hoy`, del servidor).
 */
export function diasParaReservar(f: Pick<Ficha, 'hoy' | 'reglas' | 'abiertos'>): string[] {
  const ventana = Array.from({ length: f.reglas.abreDias + 1 }, (_, i) => addDays(f.hoy, i));
  const hasta = ventana[ventana.length - 1];
  return [...ventana, ...f.abiertos.filter((d) => d > hasta).sort()];
}
