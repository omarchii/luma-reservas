import type { MotivoRechazo } from '@/db/schema';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { TITULO_TIEMPO, relojTexto, type Titulo } from '@/lib/alumna/espera-textos';
import { laHora } from '@/lib/booking/time';
import type { MotivoNoEmpieza } from '@/lib/compra/empezar';
import type { EstadoCompra, MotivoPerdioVisible, VistaCompra } from '@/lib/compra/estado';
import type { FormaRecibo } from '@/lib/dinero/recibo-esquema';
import { MESES } from '@/lib/fechas-es';
import { formatMXN } from '@/lib/formato-dinero';

/*
 * Los textos de la compra de la alumna (hueco H10 del 3b). Ninguna otra pieza escribe un texto de la compra: si a una
 * pantalla le falta uno, se pide aquí. Copiados de la fuente del dibujo aprobado (versión 1797668936-f6db,
 * `research\diseno-ui-ux\alumna-compra-2026-12-19\fuente\mas-3e-{n,o,p}.js`), con las respuestas del usuario del
 * 2026-12-19 (ELECCIONES-COMPRA.md, «Respuestas del usuario al cierre») y del 2026-12-20 (el plan, «Respuestas del usuario
 * y aprobación»). Lo que el dibujo no tiene no está: da `null` y la pantalla lo lleva a la forma genérica de su estado.
 *
 * Lo que ya escribe la app no se repite aquí: «Alguien tomó ese lugar. Elige otro.» (Elegir lugar, `lugar-panel.tsx`), el
 * boleto cargado de Pago listo («clases te quedan», «de 12 · vence 30 dic»: `saldoTexto` de `saldo.ts`), «Te quedan 11
 * clases.» (`quedanDe` de `hecha.ts`), los días y horas («Hoy, lunes 30», «10:00 AM»: `horario.ts`, `timeLabel`),
 * «Recomendado» (`Sello`) y «8 de 8 clases tomadas» (las palomitas de sin clases).
 *
 * Apartado por el usuario (2026-12-20, respuesta 1), no se escribe en esta rama: «Tus recibos» (Escríbenos), «Compraste»
 * (Ver movimientos), «Comprar otra igual · $200» (clase suelta) y los estados de carga y error de «Descargar».
 *
 * Puro y sin servidor: lo importan las piezas del navegador.
 */

export type { Titulo };

/**
 * Un título con `unido`: entre `antes` y la palabra en cursiva va un espacio duro (`\u00a0`), no uno normal, como en el
 * dibujo («Estamos&nbsp;confirmando tu&nbsp;*pago.*»): la palabra en cursiva nunca queda sola en su renglón.
 */
export type TituloCompra = Titulo & { unido?: true };

/** Espacio duro: los `&nbsp;` y `\u00a0` del dibujo se copian igual. */
const NB = '\u00a0';

/** Un aviso con su primera frase en negritas y el motivo en su renglón (`.go-msg` del dibujo). Sin motivo, `resto` es null. */
export type Mensaje = { fuerte: string; resto: string | null };

/** Un renglón con una parte en negritas al final («Apartaste el **reformer 3**»). */
export type ConFuerte = { antes: string; fuerte: string };

const t = (antes: string, enfasis: string): Titulo => ({ antes, enfasis });
const clasesDe = (n: number) => `${n} ${n === 1 ? 'clase' : 'clases'}`;
/**
 * Las frases «tus N clases» y «de N clases» solo se dibujaron con varias clases: con una clase o con el Ilimitado (`null`)
 * no tienen dibujo y dan null (apartadas para el usuario, revisión de T1), salvo el título de Pago listo (R24).
 */
const varias = (n: number | null): n is number => n !== null && n > 1;

/* ============================== El tiempo del lugar apartado (todas las pantallas) ============================== */

/** Cómo se lee el reloj: junto a un título del horario que ya dice «apartado» no se repite la palabra (R31). */
export type FormaReloj = 'completo' | 'te-quedan' | 'numero';
const ANTES_DEL_RELOJ: Record<FormaReloj, string> = { completo: 'Apartado · te quedan ', 'te-quedan': 'Te quedan ', numero: '' };

/**
 * «Apartado · te quedan 8:47», igual en todos lados (respuesta 2 del usuario, 2026-12-19), salvo en el horario junto a «Tu
 * lugar apartado» o «Tu lugar está apartado» (R31, 2026-12-21): en computadora solo «6:12» (`numero`) y, en celular, en su
 * clase y en el aviso chico, «Te quedan 6:12» (`te-quedan`; R37). `numero` va en carbón y con números de ancho fijo.
 */
export function relojApartadoTexto(seg: number, forma: FormaReloj = 'completo'): { antes: string; numero: string } {
  return { antes: ANTES_DEL_RELOJ[forma], numero: relojTexto(seg) };
}

/**
 * Lo que oye el lector de pantalla, completo en todas las formas: el `aria-label` de `relojB` de la pieza b, literal («Tu
 * lugar está apartado. Te quedan 8 minutos 47 segundos»). Sin minutos, solo los segundos; sin segundos, solo los minutos
 * (el dibujo no trae esos casos); «Te queda» solo si todo es uno («1 minuto», «1 segundo»).
 */
export function relojApartadoVoz(seg: number): string {
  const s = Math.max(0, Math.floor(seg));
  const m = Math.floor(s / 60);
  const r = s % 60;
  const min = m === 1 ? '1 minuto' : `${m} minutos`;
  const sg = r === 1 ? '1 segundo' : `${r} segundos`;
  const partes = m === 0 ? [sg] : r === 0 ? [min] : [min, sg];
  const uno = partes.length === 1 && partes[0].startsWith('1 ');
  return `Tu lugar está apartado. ${uno ? 'Te queda' : 'Te quedan'} ${partes.join(' ')}`;
}

/* ============================== N1 · Elegir lugar sin un paquete que le sirva ============================== */

export const ELEGIR_LUGAR = {
  boton: 'Elegir paquete',
  /** El renglón bajo el botón, uno solo. */
  terminado: 'Ya no te quedan clases.',
  nunca: 'Todavía no tienes paquete.',
  /** `dia`: «miércoles 2» (`diaConNumero`). */
  vence: (dia: string) => `Tu paquete vence el ${dia}.`,
} as const;

/* ============================== N2 · Elige tu paquete ============================== */

export const ELIGE_PAQUETE = {
  etiqueta: 'Sin contratos, sin permanencia',
  titulo: t('Elige tu', 'paquete.'),
  /** Quien nunca ha venido (elección 1): «¿Es tu primera vez? Pide tu clase muestra por **WhatsApp**» (la liga). */
  primeraVez: { pregunta: '¿Es tu primera vez?', pide: 'Pide tu clase muestra por', liga: 'WhatsApp' },
  /** El botón apagado, sin ninguno marcado. */
  ninguno: 'Elige un paquete',
  /** Celular y tableta con su precio; computadora, en la tarjeta de detalle, sin él. */
  continuar: (precioCents?: number) => (precioCents === undefined ? 'Continuar' : `Continuar · ${formatMXN(precioCents)}`),
  noAlcanza: 'No alcanza para esta clase',
  noAparta: 'Este paquete no aparta tu lugar.',
  /** La de toda la app (`ASinInternet`). */
  sinInternet: ALUMNA_NETWORK_ERROR,
  /** «Hoy, lunes 30 · 10:00 AM» (el día y la hora, de los que ya escribe el horario). */
  claseCuando: (dia: string, hora: string) => `${dia} · ${hora}`,
  claseCoach: (coach: string, reformer: number) => `Con ${coach} · Reformer ${reformer}`,
  /** Computadora, en «Tu clase» de la columna derecha. */
  claseCoachPc: (coach: string, minutos: number) => `Con ${coach} · ${minutos} minutos`,
  reformer: (n: number) => `Reformer ${n}`,
  tuClase: 'Tu clase',
  buenoSaber: 'Bueno saber',
  cuantas: '¿Cuántas clases quieres?',
  paquetesAria: 'Paquetes',
  cerrarAria: 'Cerrar y regresar',
} as const;

/** La hoja de N2 al tocar «Continuar» con la clase llena o cerrada (pieza b, `HOJA_B`). Con ✕, sin negación (D-69). */
export const HOJA_CLASE = {
  clase_llena: { titulo: t('La clase se', 'llenó.'), apoyo: 'Alguien tomó el último lugar.' },
  clase_cerrada: { titulo: t('Ya no se puede', 'reservar.'), apoyo: 'Las reservas ya cerraron.' },
  botones: { paquete: 'Comprar solo el paquete', horario: 'Ver el horario', cerrar: 'Cerrar' },
} as const;

/* ============================== N3 · Ya no tiene clases (sobre una clase) ============================== */

export const SIN_CLASES = {
  titulo: {
    /** Celular y tableta. */
    terminoCel: t('Uy, se acabaron tus', 'clases.'),
    /** Computadora, con las palomitas y sin renglón de apoyo. */
    terminoPc: t('¿Vamos por otra', 'ronda?'),
    /** En los tres anchos, sin aro. */
    vencio: t('Tu paquete', 'venció.'),
  },
  /** El renglón de apoyo de celular y tableta. Solo con un paquete de varias clases: con una ya tomada, sin renglón (R32). */
  termino: (clases: number | null) => (varias(clases) ? `Tu paquete de ${clases} clases se${NB}terminó.` : null),
  /**
   * `venceOn`: el día que venció («2026-11-28»): «28 de noviembre», con espacios duros como el dibujo. El Ilimitado (`null`) y
   * la clase suelta, sin número de clases (R32, el usuario, 2026-12-21).
   */
  vencio: (clases: number | null, venceOn: string) =>
    `${clases === null ? 'Tu plan ilimitado' : varias(clases) ? `Tu paquete de ${clases} clases` : 'Tu clase'} venció el ${Number(venceOn.slice(8, 10))}${NB}de${NB}${MESES[Number(venceOn.slice(5, 7)) - 1]}.`,
  otroIgual: (precioCents: number) => `Comprar otro igual · ${formatMXN(precioCents)}`,
  verPaquetes: 'Ver paquetes',
  /** En lugar del renglón de apoyo, una frase por renglón. */
  sinInternet: ALUMNA_NETWORK_ERROR.split(/(?<=\.) /),
  cerrar: 'Cerrar',
} as const;

/* ============================== N4 · Paquetes y el horario ============================== */

export const PAQUETES_Y_HORARIO = {
  /** Computadora, bajo el precio de la tarjeta de detalle. */
  comprar: 'Comprar',
  /** La clase muestra, en lugar de «Comprar» o de la flecha. */
  enEstudio: 'Se paga en el estudio',
  /** La tarjeta acostada del horario de computadora. */
  tarjeta: 'Comprar paquete',
  desde: (precioCents: number) => `Desde ${formatMXN(precioCents)}`,
} as const;

/* ============================== N5 · Su lugar apartado, visto desde fuera de Pago ============================== */

export const LUGAR_APARTADO = {
  /** El aviso chico que flota en el horario, con el reloj. */
  aviso: { titulo: 'Tu lugar está apartado', boton: 'Pagar', botonAria: 'Pagar: seguir con tu compra' },
  /** Su clase en la lista del día, con el reloj. */
  enClase: 'Tu lugar apartado',
  verlo: 'Verlo',
  /** Cambió de reformer y su paquete ya no se vende (R36), bajo el botón, donde van los otros errores. */
  noSeVende: 'Este paquete ya no está a la venta. Elige otro.',
  /** Celular: la tarjeta entera se toca; a su nombre de siempre se le suma esto. */
  claseAria: (nombre: string) => `${nombre}, tu lugar está apartado`,
  /** Elegir lugar de esa clase: celular y tableta (con punto) y computadora (sin él, como «Elige tu lugar»). */
  titulo: t('Tu lugar está', 'apartado.'),
  tituloPc: t('Tu lugar está', 'apartado'),
  apartaste: (n: number): ConFuerte => ({ antes: 'Apartaste el ', fuerte: `reformer ${n}` }),
  cambias: (n: number): ConFuerte => ({ antes: 'Cambias al ', fuerte: `reformer ${n}` }),
  seguir: 'Seguir con mi compra',
  seguirConLugar: (n: number) => `Seguir con el lugar ${n}`,
  /** En el salón, el suyo. */
  tuyo: 'Tuyo',
  /** El aviso que flota al acabarse el tiempo, una frase por renglón. */
  acabo: ['Se acabó el tiempo.', 'Tu lugar quedó libre.'],
  /** Con Elegir lugar abierta: la hoja de la lista de espera, con ✕ y «Seguir con mi compra». */
  hojaAcabo: { titulo: TITULO_TIEMPO, apoyo: 'Tu lugar quedó libre.' },
} as const;

/* ============================== O1 a O3 · Pago ============================== */

const NO_PASO = 'No pasó tu pago. No se te cobró.';
const RECHAZO: Record<MotivoRechazo, Mensaje> = {
  fondos: { fuerte: NO_PASO, resto: 'Tu tarjeta no tiene saldo suficiente.' },
  datos: { fuerte: NO_PASO, resto: 'Revisa el número, la fecha y el código.' },
  vencida: { fuerte: NO_PASO, resto: 'Esa tarjeta ya venció.' },
  verificacion: { fuerte: NO_PASO, resto: 'No se completó la verificación de tu banco.' },
  banco: { fuerte: NO_PASO, resto: 'Tu banco no autorizó el pago. Llámale o usa otra tarjeta.' },
  // El técnico no repite (DIBUJO-o, decisión 8).
  tecnico: { fuerte: 'No pudimos cobrar. No se te cobró.', resto: 'Intenta otra vez.' },
};

/** Por qué no pasó. Sin motivo no se pone uno (el dibujo caía en «sin saldo» solo para enseñar): queda la primera frase. */
export function rechazoTexto(m: MotivoRechazo | null): Mensaje {
  return m ? RECHAZO[m] : { fuerte: NO_PASO, resto: null };
}

const PERDIO: Record<MotivoPerdioVisible, string> = {
  tiempo: 'Se acabó el tiempo de tu lugar. Puedes comprar tu paquete y reservar después.',
  clase_cancelada: 'El estudio canceló esa clase. Tu paquete sí lo puedes comprar.',
  clase_movida: 'El estudio cambió la hora de esa clase.',
  reformer_fuera: 'Ese lugar salió de uso y la clase se llenó.',
  // El estudio cedió su lugar y no quedó otro: su reformer sigue en uso (R38).
  clase_llena: 'La clase se llenó. Puedes comprar tu paquete y elegir otra.',
};

/** El renglón que toma el lugar de la clase en el boleto cuando perdió el lugar (`p.gopagt.tiempo`). */
export function perdioTexto(m: MotivoPerdioVisible): string {
  return PERDIO[m];
}

export const PAGO = {
  titulo: t('Paga tu', 'paquete.'),
  /** Solo con su clase; se quita a 360 y con un error o sin lugar. */
  etiqueta: 'Para reservar tu clase',
  cabeza: { regresar: 'Regresar', regresarAria: 'Regresar a Elige tu paquete', cerrar: 'Cerrar' },
  /** Computadora: el riel; y el nombre del boleto para el lector. */
  riel: 'Tu compra',
  boletoAria: 'Tu compra',
  /** El nombre de la pieza de pago para el lector. */
  piezaAria: 'Pieza de pago',
  piezaCargandoAria: 'Cargando el pago',
  vigencia: (dias: number) => `Vigencia ${dias} ${dias === 1 ? 'día' : 'días'} · no es reembolsable`,
  /** Ya tiene un paquete: el nuevo espera en fila. */
  enFila: 'Empieza cuando se acabe el que tienes.',
  /** La clase en el boleto, bajo «Hoy, 10:00 AM». */
  conCoach: (coach: string, reformer: number) => `con ${coach} · Reformer ${reformer}`,
  /** El tiempo en cero con el pago sin resolver. */
  revisandoLugar: 'Revisando tu lugar…',
  /** Con una oferta viva de la lista de espera, sin cuenta regresiva. `hora`: «09:20». */
  guardamos: (hora: string) => `Te lo guardamos hasta ${laHora(hora)}`,
  reformerCambio: (antes: number) => `Tu lugar cambió: el Reformer ${antes} salió de uso.`,
  /** El estudio se lo cambió para acomodar a otra alumna: su reformer sigue en uso (R36). */
  reformerCedido: (ahora: number) => `Tu lugar cambió: ahora es el Reformer ${ahora}.`,
  pagar: (precioCents: number) => `Pagar ${formatMXN(precioCents)}`,
  pagando: 'Pagando…',
  verificando: 'Verificando con tu banco…',
  intentarConPrecio: (precioCents: number) => `Intentar otra vez · ${formatMXN(precioCents)}`,
  intentar: 'Intentar otra vez',
  escribir: 'Escribir al estudio',
  /** Sin WhatsApp en Datos del estudio: lleva a la pantalla Escríbenos. */
  escribenos: 'Escríbenos',
  revisar: 'Revisar otra vez',
  empezar: 'Empezar otra vez',
  /** Cobro en la página de Conekta (`PantallaCobro` `redirigir`). */
  redirigido: { apoyo: 'Pagas en la página segura de Conekta y regresas aquí.', boton: (precioCents: number) => `Ir a pagar · ${formatMXN(precioCents)}` },
  sinInternet: { fuerte: 'Sin internet.', resto: 'Lo que escribiste sigue aquí.' } satisfies Mensaje,
  sinAbrir: { fuerte: 'No pudimos abrir el pago.', resto: 'No se te cobró nada.' } satisfies Mensaje,
  /** La pasarela no acepta su correo (Parte zk, aprobada el 2026-12-28). */
  correo: { fuerte: 'El pago en línea no acepta tu correo.', resto: 'Escríbenos y te ayudamos a pagar.' } satisfies Mensaje,
  muchos: { fuerte: 'Van varios intentos.', resto: 'Espera una hora o escríbenos.' } satisfies Mensaje,
  confirmando: { etiqueta: 'Tu pago', titulo: { antes: `Estamos${NB}confirmando tu`, enfasis: 'pago.', unido: true } satisfies TituloCompra, tarda: 'Está tardando. Puedes cerrar: te avisamos en cuanto quede.', aria: 'Confirmando' },
  cerrada: { etiqueta: 'Tu compra', titulo: t('Esta compra se', 'cerró.'), lead: 'No se te cobró nada.' },
  /**
   * R1 de la parte r (DIBUJO-r, versión 1797790293-4a3b, `fuente\mas-3e-r.js`): la compra que canceló al empezar otra y cuyo
   * pago sí se cobró (`cobrada_de_mas`). La página de «La compra se cerró» con otro título, otro renglón y otros botones. Nunca
   * dice «no se te cobró» ni cuándo o por dónde llega la devolución (no se sabe). Su boleto va sin `vigencia` (`llevaVigencia`).
   */
  deMas: {
    etiqueta: 'Tu compra',
    titulo: { antes: 'Este pago sí se', enfasis: 'cobró.', unido: true } satisfies TituloCompra,
    /** `devolverCents`: lo cobrado de más (`VistaCompra.devolverCents`). */
    lead: (devolverCents: number) => `Ya tenías tu paquete con tu otra compra. Te${NB}vamos a devolver${NB}${formatMXN(devolverCents)}.`,
    /**
     * Su otra compra está pagada y sin entregar (`VistaCompra.enRevision`; DIBUJO-u, versión 1797934498-7a96): lo decide
     * Gerencia, así que no promete devolución ni paquete. Es lo único que cambia de la página.
     */
    leadRevision: `Lo estamos revisando junto con tu otra compra. El${NB}estudio te${NB}va a${NB}escribir.`,
    /** Ya devuelto todo (R38). La lista de recibos dice solo «Te devolvimos $2,100.». */
    leadDevuelto: (devueltoCents: number) => `Ya tenías tu paquete con tu otra compra. Te${NB}devolvimos${NB}${formatMXN(devueltoCents)}.`,
    /** Lo mismo con su otra compra sin entregar (`VistaCompra.otraSinEntregar`): su paquete no lo tiene (aprobado el 2026-12-22). */
    leadDevueltoSinOtra: (devueltoCents: number) => `Te${NB}devolvimos${NB}${formatMXN(devueltoCents)}.`,
    boton: 'Ver mis pagos',
    /** Abre el WhatsApp del estudio; el mensaje ya escrito no se definió (DIBUJO-r, «Lo que falta»). */
    liga: 'Escríbenos',
    ligaAria: 'Escríbenos por WhatsApp',
  },
} as const;

/**
 * «¿Prefieres transferir?» (parte w del dibujo, aprobada el 2026-12-22). No dice cuentas, plazos ni confirmación, y del lugar solo
 * lo que es verdad con el reloj corriendo y en cero.
 */
export const TRANSFERIR = {
  liga: '¿Prefieres transferir?',
  /** Se parte siempre en «Para transferir,»: el resto va unido (también con su última palabra). */
  titulo: t(`Para transferir, habla${NB}con${NB}el`, 'estudio.'),
  lugar: `Por transferencia no se guarda tu lugar. Si${NB}queda alguno, el${NB}estudio te${NB}reserva.`,
  whatsapp: 'Escribir por WhatsApp',
  llamar: (telefono: string) => `Llamar al ${telefono}`,
  llamarAria: (telefono: string) => `Llamar al estudio, ${telefono}`,
  escribenos: 'Escríbenos',
} as const;

/**
 * Si el boleto de Pago lleva `PAGO.vigencia` («Vigencia 30 días · no es reembolsable»): en todos los estados salvo
 * `cobrada_de_mas` (DIBUJO-r, decisión 2, aprobado el 2026-12-20): ese paquete no se entrega y ese dinero sí regresa.
 */
export function llevaVigencia(estado: EstadoCompra): boolean {
  return estado !== 'cobrada_de_mas';
}

/* ============================== O4 · El resultado ============================== */

export const PAGO_LISTO = {
  etiqueta: 'Pago listo',
  /** «Ya tienes tus 12 clases.», y con la misma forma, el Ilimitado (`null`) y una sola clase (R24, 2026-12-21). */
  titulo: (clases: number | null): Titulo => (varias(clases) ? t('Ya tienes tus', `${clases} clases.`) : t('Ya tienes tu', clases === null ? 'plan ilimitado.' : 'clase.')),
  /** Perdió su lugar o no se entregó; y en vez de `titulo`, si ya no hay paquete en pie que nombrar (R24). */
  pasoTitulo: t('Tu pago sí', 'pasó.'),
  perdio: { etiqueta: 'Pago listo', lead: 'Tu lugar ya no estaba.', boton: 'Elegir otra hora' },
  entrega: { etiqueta: 'Tu pago', lead: 'Falta un detalle con tu paquete y el estudio te va a escribir.', boton: 'Escribir al estudio' },
  /** En el lugar del renglón de apoyo, si su clase no quedó reservada por el estudio (R26, 2026-12-21). */
  cambio: { cancelada: 'El estudio canceló esa clase.', movida: 'Esa clase cambió de hora.' },
  sinClase: 'Elegir mi clase',
  recibo: 'El recibo va en camino a tu correo.',
  /** La reserva hecha en computadora: en lugar de su primera frase, con lo que le queda (`quedanDe(…).frase`). */
  confirmacionYRecibo: (fraseQuedan: string) => ['La confirmación y tu recibo van en camino a tu correo.', fraseQuedan].filter(Boolean).join(' '),
  /** La tarjeta de su clase, bajo el día y la hora. */
  claseCoach: (coach: string, minutos: number) => `con ${coach} · ${minutos} min`,
  claseAria: 'Tu clase',
  cerrar: 'Cerrar',
} as const;

/**
 * Qué sigue con la clase pendiente (`claseDespues`). `hora`: la de la clase, «10:00»; solo hace falta para «Reservar la de
 * las …» (sin ella no hay botón, y «Elegir otra clase» sigue).
 */
export function claseDespuesTextos(c: NonNullable<VistaCompra['claseDespues']>, hora: string | null): { boton: string | null; liga: string } {
  if (c === 'reservar') return { boton: hora ? `Reservar la de ${laHora(hora)}` : null, liga: 'Elegir otra clase' };
  if (c === 'tomar_mi_lugar') return { boton: 'Tomar mi lugar', liga: 'Elegir otra clase' };
  // Sin lugar en su clase: solo la liga (plan, T4 paso 1).
  return { boton: null, liga: 'Elegir otra clase' };
}

/* ============================== Cada estado de la compra ============================== */

/** Lo que la página sabe para escoger sus textos. `hora`: la de su clase («10:00»); `tarda`: pasaron 2 min confirmando. */
export type DatosEstado = {
  precioCents: number;
  clases: number | null;
  motivoRechazo: MotivoRechazo | null;
  claseDespues: VistaCompra['claseDespues'];
  hora: string | null;
  tarda: boolean;
  /** Solo en 'cobrada_de_mas' (`VistaCompra.devolverCents`); sin él, su renglón de apoyo no sale (no se inventa el monto). */
  devolverCents?: number | null;
  /** Ya devuelto todo (`VistaCompra.devueltoCents`): «… Te devolvimos $2,100.» (R38). */
  devueltoCents?: number | null;
  /** Solo en 'cobrada_de_mas' (`VistaCompra.enRevision`): su otra compra está pagada y sin entregar (DIBUJO-u). */
  enRevision?: boolean;
  /** Con `devueltoCents` (`VistaCompra.otraSinEntregar`): su otra compra sigue sin entregar; no se dice que ya tenía su paquete. */
  otraSinEntregar?: boolean;
  /**
   * Con una oferta viva de la lista de espera en su clase (`CompraParaAlumna.ofertaHasta`): en 'por_pagar_sin_lugar' su
   * clase va en el boleto con «Te lo guardamos hasta…» y lleva «Para reservar tu clase» (Fable, sesión 6, punto 2).
   */
  oferta?: boolean;
};

/** Los textos de una pantalla de la compra: Pago (etiqueta, título, aviso y botón) o el resultado (más su recibo y la liga). */
export type TextosEstado = {
  etiqueta: string | null;
  titulo: TituloCompra | null;
  lead: string | null;
  mensaje: Mensaje | null;
  boton: string | null;
  liga: string | null;
  /** El nombre accesible de la liga, si es distinto de su texto («Escríbenos por WhatsApp»). */
  ligaAria: string | null;
  recibo: string | null;
};

const vacio: TextosEstado = { etiqueta: null, titulo: null, lead: null, mensaje: null, boton: null, liga: null, ligaAria: null, recibo: null };

/**
 * Los textos de cada estado (spec 3b §4 y el dibujo). `anulada` no tiene: la página lleva al recibo. `pagada_con_reserva`
 * es la «Reserva hecha» de siempre: solo suma el renglón del recibo. Lo que cambia por cómo se cobra (redirigido) y el
 * tiempo del lugar son de `PAGO`.
 */
export function textosDeEstado(estado: EstadoCompra, d: DatosEstado): TextosEstado | null {
  const s = (x: Partial<TextosEstado>): TextosEstado => ({ ...vacio, ...x });
  switch (estado) {
    case 'por_pagar_con_lugar':
      return s({ etiqueta: PAGO.etiqueta, titulo: PAGO.titulo, boton: PAGO.pagar(d.precioCents) });
    case 'por_pagar_sin_lugar':
      return s({ etiqueta: d.oferta ? PAGO.etiqueta : null, titulo: PAGO.titulo, boton: PAGO.pagar(d.precioCents) });
    case 'no_paso':
      return s({ titulo: PAGO.titulo, mensaje: rechazoTexto(d.motivoRechazo), boton: PAGO.intentarConPrecio(d.precioCents) });
    case 'sin_abrir':
      return s({ titulo: PAGO.titulo, mensaje: PAGO.sinAbrir, boton: PAGO.intentar });
    case 'correo_no_aceptado':
      return s({ titulo: PAGO.titulo, mensaje: PAGO.correo, boton: PAGO.escribir });
    case 'muchos_intentos':
      return s({ titulo: PAGO.titulo, mensaje: PAGO.muchos, boton: PAGO.escribir });
    case 'confirmando':
      return s({ etiqueta: PAGO.confirmando.etiqueta, titulo: PAGO.confirmando.titulo, lead: d.tarda ? PAGO.confirmando.tarda : null, boton: d.tarda ? PAGO.revisar : null });
    case 'cerrada':
      return s({ etiqueta: PAGO.cerrada.etiqueta, titulo: PAGO.cerrada.titulo, lead: PAGO.cerrada.lead, boton: PAGO.empezar });
    case 'cobrada_de_mas':
      return s({
        etiqueta: PAGO.deMas.etiqueta,
        titulo: PAGO.deMas.titulo,
        lead: d.enRevision
          ? PAGO.deMas.leadRevision
          : d.devolverCents
            ? PAGO.deMas.lead(d.devolverCents)
            : d.devueltoCents
              ? (d.otraSinEntregar ? PAGO.deMas.leadDevueltoSinOtra : PAGO.deMas.leadDevuelto)(d.devueltoCents)
              : null,
        boton: PAGO.deMas.boton,
        liga: PAGO.deMas.liga,
        ligaAria: PAGO.deMas.ligaAria,
      });
    case 'pagada_sin_clase':
      return s({ etiqueta: PAGO_LISTO.etiqueta, titulo: PAGO_LISTO.titulo(d.clases), boton: PAGO_LISTO.sinClase, recibo: PAGO_LISTO.recibo });
    case 'pagada_clase_pendiente': {
      const c = d.claseDespues ? claseDespuesTextos(d.claseDespues, d.hora) : null;
      return s({ etiqueta: PAGO_LISTO.etiqueta, titulo: PAGO_LISTO.titulo(d.clases), boton: c?.boton ?? null, liga: c?.liga ?? null, recibo: PAGO_LISTO.recibo });
    }
    case 'pagada_perdio_lugar':
      return s({ etiqueta: PAGO_LISTO.perdio.etiqueta, titulo: PAGO_LISTO.pasoTitulo, lead: PAGO_LISTO.perdio.lead, boton: PAGO_LISTO.perdio.boton, recibo: PAGO_LISTO.recibo });
    case 'pagada_sin_entregar':
      return s({ etiqueta: PAGO_LISTO.entrega.etiqueta, titulo: PAGO_LISTO.pasoTitulo, lead: PAGO_LISTO.entrega.lead, boton: PAGO_LISTO.entrega.boton, recibo: PAGO_LISTO.recibo });
    case 'pagada_con_reserva':
      return s({ recibo: PAGO_LISTO.recibo });
    case 'anulada':
      return null;
  }
}

/* ============================== Por qué no empezó la compra ============================== */

export type TextoNoEmpieza =
  | { tipo: 'hoja'; titulo: Titulo; apoyo: string }
  | { tipo: 'muchos'; mensaje: Mensaje; boton: string };

/**
 * El texto de un `MotivoNoEmpieza` (o de `paquete_cambio`), o null si no tiene: `ya_pagada` y `confirmando` van a su compra
 * (la página lo dice); `no_se_vende`, `cobros_apagados`, `muestra_en_estudio` y `algo_cambio` recargan; `paquete_cambio`
 * pone el precio nuevo en la tarjeta y el botón; `lugar_tomado` regresa a Elegir lugar, que dice lo suyo de siempre
 * («Alguien tomó ese lugar. Elige otro.», respuesta 7). `muchas_compras`: el texto de muchos intentos (respuesta 6).
 */
export function textoNoEmpieza(m: MotivoNoEmpieza | 'paquete_cambio'): TextoNoEmpieza | null {
  if (m === 'clase_llena' || m === 'clase_cerrada') return { tipo: 'hoja', ...HOJA_CLASE[m] };
  if (m === 'muchas_compras') return { tipo: 'muchos', mensaje: PAGO.muchos, boton: PAGO.escribir };
  return null;
}

/* ============================== P1 a P3 · Pagos y recibos ============================== */

export const RECIBOS = {
  /** Tu cuenta: su renglón (en computadora, la ficha). El grupo «Tus compras» es del armazón (`menu.ts`). */
  entrada: { titulo: 'Pagos y recibos', apoyo: 'Lo que has comprado, con su recibo' },
  etiqueta: 'Tus compras',
  titulo: t('Pagos y', 'recibos'),
  /** Cómo está, en dos palabras: viva en carbón (`en_espera`, `vigente`), pasada en gris. */
  estado: {
    en_espera: 'En espera',
    vigente: (quedan: number) => `Te quedan ${quedan}`,
    /** El Ilimitado vigente: la palabra de Tu paquete («sin límite», `tu-paquete.ts`), en carbón como `vigente` (ELECCIONES-COMPRA, renglón 152). */
    ilimitado: 'Sin límite',
    terminado: 'Terminado',
    vencido: 'Vencido',
    anulado: 'Anulado',
    /** Pagó y aún no recibe su paquete. */
    pagado: 'Pagado',
    /** La compra que canceló al empezar otra y cuyo pago sí se cobró (DIBUJO-r): en carbón, como lo vivo. */
    cobrado_de_mas: 'Cobrado de más',
    /** La misma, mientras su otra compra está pagada y sin entregar (DIBUJO-u): «de más» daría por hecho cuál de los dos pagos sobra. */
    en_revision: 'En revisión',
  },
  /** El renglón de más, solo donde hace falta (`sinEntregar` con ícono y letra en tierra). */
  renglon: {
    enFila: 'Empieza cuando se acabe el que tienes.',
    sinEntregar: 'Falta un detalle. El estudio te va a escribir.',
    devuelto: (cents: number) => `Te devolvimos ${formatMXN(cents)}.`,
    /** Bajo «Cobrado de más», con ícono de información y letra en tierra (DIBUJO-r). No dice cuándo ni por dónde. */
    teLoDevolvemos: 'Te lo devolvemos.',
    /** Bajo «En revisión», con la misma forma (DIBUJO-u). */
    enRevision: 'El estudio te va a escribir.',
  },
  /** Computadora, junto a la fecha («30 nov 2026 · en línea»). */
  canal: { en_linea: 'en línea', estudio: 'en el estudio' },
  columnas: ['Paquete', 'Fecha', 'Cómo está', 'Total'],
  filaAria: (paquete: string, fecha: string, totalCents: number, estado: string) => `${paquete}, ${fecha}, ${formatMXN(totalCents)}. ${estado}. Ver recibo`,
  /** El renglón «Cobrado de más» (DIBUJO-r): no tiene recibo, abre su compra. */
  /** `devueltoCents`: solo si ya se devolvió todo; entonces dice «te devolvimos $2,100». */
  filaDeMasAria: (paquete: string, fecha: string, totalCents: number, devueltoCents: number | null = null) => `${paquete}, ${fecha}, ${formatMXN(totalCents)}. Cobrado de más: ${devueltoCents ? `te devolvimos ${formatMXN(devueltoCents)}` : 'te lo devolvemos'}. Ver mi compra`,
  /** El renglón «En revisión» (DIBUJO-u): tampoco tiene recibo, abre su compra. */
  filaEnRevisionAria: (paquete: string, fecha: string, totalCents: number) => `${paquete}, ${fecha}, ${formatMXN(totalCents)}. En revisión: el estudio te va a escribir. Ver mi compra`,
  /** Un pago confirmándose, arriba y aparte; abre su compra. */
  confirmando: {
    titulo: 'Confirmando tu pago',
    detalle: (paquete: string, totalCents: number) => `${paquete} · ${formatMXN(totalCents)}`,
    aria: (paquete: string, totalCents: number) => `Estamos confirmando tu pago de ${paquete}, ${formatMXN(totalCents)}. Ver mi compra`,
  },
  vacia: { titulo: t('Aquí van a salir tus', 'recibos.'), boton: 'Ver paquetes' },
} as const;

/** Lo que `RECIBO.forma` necesita de cada pago del recibo (`ReciboSnapshot['pagos']`): de la tarjeta, los últimos 4 y la marca. */
export type PagoDelRecibo = { forma: FormaRecibo; ultimos4: string | null; marca?: string | null };

const RECIBO_TARJETA = (ultimos4: string) => `Tarjeta terminada en ${ultimos4}`;

/** Con qué se pagó, a grandes rasgos: las tres tarjetas (terminal, en línea y devolución a la tarjeta) son una sola clase. */
const claseDePago = (forma: FormaRecibo) => (forma === 'efectivo' ? 'efectivo' : forma === 'transferencia' ? 'transferencia' : 'tarjeta');
/** Dónde se cobró la tarjeta: en la terminal del estudio o en línea (incluida la devolución a la tarjeta). */
const origenDeTarjeta = (forma: FormaRecibo) => (forma === 'terminal' ? 'terminal' : 'en_linea');

/**
 * Cómo pagó (R17 y R22, 2026-12-20): una sola función para la pantalla («Pagaste con», «Regresó a»), el PDF («Forma de pago»)
 * y el correo. Con una forma, o con varios pagos de la misma: «Efectivo», «Transferencia» o la tarjeta («Tarjeta terminada
 * en 4242»; terminal sin últimos 4: «Tarjeta»; en línea o devolución a la tarjeta, `pasarela`, solo con sus últimos 4).
 * SPEI, traspaso y en línea sin últimos 4 no tienen texto aprobado: null, y con varios pagos basta uno así para que sea null.
 * Con formas distintas, o sin pagos, null (el renglón no sale).
 *
 * Varios pagos con tarjeta dicen «terminada en» solo si el dato prueba que es la misma: todos con los mismos últimos 4, de
 * un mismo origen (terminal, o en línea) y sin dos marcas conocidas distintas. Si no, «Tarjeta»: terminal y en línea con los
 * mismos últimos 4 no prueban que sea la misma tarjeta.
 */
function formaDelRecibo(pagos: readonly PagoDelRecibo[]): string | null {
  if (pagos.length === 0) return null;
  const textos = pagos.map(formaDeUnPago);
  if (textos.includes(null)) return null;
  const clases = new Set(pagos.map((p) => claseDePago(p.forma)));
  if (clases.size > 1) return null;
  if (!clases.has('tarjeta')) return textos[0];
  const mismosUltimos4 = new Set(textos).size === 1;
  const mismoOrigen = new Set(pagos.map((p) => origenDeTarjeta(p.forma))).size === 1;
  const marcas = new Set(pagos.flatMap((p) => (p.marca ? [p.marca.trim().toLowerCase()] : [])));
  return mismosUltimos4 && mismoOrigen && marcas.size <= 1 ? textos[0] : 'Tarjeta';
}

/** Cómo pagó un solo pago, o null si no hay texto aprobado para esa forma. */
function formaDeUnPago({ forma, ultimos4 }: PagoDelRecibo): string | null {
  switch (forma) {
    case 'efectivo':
      return 'Efectivo';
    case 'terminal':
      return ultimos4 ? RECIBO_TARJETA(ultimos4) : 'Tarjeta';
    case 'transferencia':
      return 'Transferencia';
    case 'en_linea':
    case 'pasarela':
      return ultimos4 ? RECIBO_TARJETA(ultimos4) : null;
    case 'spei':
    case 'traspaso':
      return null;
  }
}

export const RECIBO = {
  titulo: t('Tu', 'recibo'),
  etiqueta: 'Pagos y recibos',
  renglones: { fecha: 'Fecha', paquete: 'Paquete', vigencia: 'Vigencia', pagaste: 'Pagaste con', total: 'Total', moneda: 'MXN', recibo: 'Recibo' },
  vigencia: (dias: number) => `${dias} ${dias === 1 ? 'día' : 'días'}`,
  forma: formaDelRecibo,
  reemplaza: (folio: string) => `Reemplaza al recibo ${folio}.`,
  devolucion: { titulo: 'Devolución', folio: 'Folio', fecha: 'Fecha', devolvimos: 'Te devolvimos', regreso: 'Regresó a' },
  cancelado: 'Este recibo se canceló.',
  botones: { descargar: 'Descargar', factura: 'Pedir factura' },
  /** El mensaje de «Pedir factura», como los de Escríbenos y Mis datos («Hola, soy …»); sin nombre, «Hola.». */
  facturaMensaje: (nombre: string, folio: string) => `${nombre.trim() ? `Hola, soy ${nombre.trim()}.` : 'Hola.'} Quiero pedir la factura de mi recibo ${folio}.`,
} as const;

/* ============================== P4 · El PDF y el correo del recibo ============================== */

export const PDF_RECIBO = {
  marca: 'Pilates · Cancún',
  recibo: 'Recibo',
  recibimos: 'Recibimos de',
  columnas: ['Concepto', 'Vigencia', 'Importe'],
  /** «Paquete de 12 clases» solo con varias clases; con una o el Ilimitado (null), null: no tiene dibujo (va el nombre guardado). */
  concepto: (clases: number | null) => (varias(clases) ? `Paquete de ${clases} clases` : null),
  total: 'Total',
  formaDePago: 'Forma de pago',
  /** Lo devuelto, bajo «Forma de pago» (DIBUJO-u). No dice cuándo ni por dónde llega el dinero. */
  devoluciones: {
    titulo: (cuantas: number) => (cuantas > 1 ? 'Devoluciones' : 'Devolución'),
    folio: 'Folio',
    fecha: 'Fecha',
    forma: 'Forma',
    importe: 'Importe',
    /** Solo con dos o más. */
    total: 'Total devuelto',
  },
  whatsapp: (numero: string) => `WhatsApp ${numero}`,
  noEsFactura: 'Este recibo no es una factura. Si la necesitas, pídela por WhatsApp con este folio.',
} as const;

/** El correo del recibo, con la plantilla vigente «El boleto» y sin «¿Algo no cuadra?» (respuesta 4). */
export const CORREO_RECIBO = {
  /** Con el Ilimitado (sin número), «Tu recibo de LÜMA» (R20). «Este recibo no es una factura» no va en el correo. */
  asunto: (clases: number | null): string => (clases === null ? 'Tu recibo de LÜMA' : `Tu recibo de LÜMA: ${clasesDe(clases)}`),
  titulo: 'Tu recibo',
  /** Con una clase o el Ilimitado, null: no tiene dibujo. */
  gracias: (nombre: string, clases: number | null) => (varias(clases) ? `Gracias por tu compra, ${nombre}. Ya tienes tus ${clases} clases.` : null),
  renglones: { folio: 'Folio', fecha: 'Fecha', paquete: 'Paquete', vigencia: 'Vigencia', pagaste: 'Pagaste con', total: 'Total' },
  verlo: { antes: 'Lo puedes ver y descargar cuando quieras en ', liga: 'Pagos y recibos', despues: '.' },
} as const;

/* ============================== P5 · Los tres avisos de la compra ============================== */

export const AVISOS_COMPRA = {
  /** Con una clase o el Ilimitado, el cuerpo es null: no tiene dibujo. */
  compra_lista: { titulo: 'Tu pago quedó', cuerpo: (clases: number | null) => (varias(clases) ? `Ya tienes tus ${clases} clases` : null) },
  compra_sin_lugar: { titulo: 'Tu pago sí pasó', cuerpo: `Tu lugar ya no estaba. Elige otra${NB}hora` },
  compra_sin_entregar: { titulo: 'Tu pago sí pasó', cuerpo: 'Falta un detalle con tu paquete. El estudio te va a escribir' },
} as const;
