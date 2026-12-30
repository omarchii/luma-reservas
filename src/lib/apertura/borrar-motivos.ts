import { NOMBRE_BORRADA } from '@/lib/alumna-borrada';
import { NOTA_MAX } from '@/lib/equipo/nota';
import { DIAS, MESES } from '@/lib/fechas-es';
import { BORRADO, plegar, type QuienEra } from './borrar-textos';

/*
 * Quitar a una alumna de los motivos del pago a coaches (spec 4c §16, 41). Sin base. Un motivo es el texto de una cantidad,
 * y lo quitado no regresa: se quita solo lo que es claramente ella, y todo lo demás que pueda serlo se queda y se dice.
 */

/** Solas nunca son su nombre («Van 3 clases» no es van Dijk). */
const PARTICULAS: ReadonlySet<string> = new Set('de del la las los el y e van von der den da das do dos di du le san'.split(' '));
/** Las que lleva cualquier frase: sueltas y con mayúscula tampoco dicen nada, salvo que su apellido acabe en ella. */
const DE_TODOS: ReadonlySet<string> = new Set('de del la las los el y e'.split(' '));
const pieza = (x: string): string[] => plegar(x).plano.match(/[\p{L}\p{N}]+/gu) ?? [];

/** Palabras que también son una fecha o una cantidad («las clases de Abril», «Dos clases»). */
const DE_FECHA_O_CANTIDAD: ReadonlySet<string> = new Set([
  ...MESES, ...DIAS, 'uno', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'quince', 'veinte', 'treinta', 'cien', 'mil', 'medio', 'media',
].map((x) => plegar(x).plano));
const corta = (x: string) => plegar(x).plano.slice(0, 3);
const ABREVIADAS: ReadonlySet<string> = new Set([...MESES, ...DIAS].map(corta).concat('sept'));
const esFecha = (p: string) => DE_FECHA_O_CANTIDAD.has(p) || ABREVIADAS.has(p);
/**
 * Nombres que también son una cosa, un lugar, un día o una marca. Sueltos nunca se quitan, ni con «avisó» junto. Es solo un
 * freno de más: sin nada que diga que es una persona, ninguna palabra suelta se quita, esté aquí o no.
 */
const COMUNES: ReadonlySet<string> = new Set(
  `luz sol mar luna estrella aurora alba rocio nieves lluvia cielo flor flores rosa rosas rosario violeta margarita azucena jazmin iris perla gema marina playa
  campos campo prado rios rio montes monte sierra valle valles vega costa isla lago fuente fuentes camino puerta puertas puente mesa silla casa casas castillo torre torres
  iglesia iglesias plaza calle paz cruz gloria esperanza victoria consuelo dolores angustias soledad pilar caridad piedad merced mercedes gracia gracias milagros remedios
  salud pena guerra guarda guerrero cortes corte reyes rey santa santo santos pascua navidad pascual angel angeles bueno buena vale segura seguro bravo alegre feliz franco justo
  bello bella linda lindo dulce delgado delgada calvo rubio moreno morena blanco blanca rojo roja verde pardo rosado tinto rico caro grande bajo largo mayor menor nuevo hermosa
  leon merida guadalajara toledo valencia cordoba granada sevilla madrid burgos segovia soria zamora avila asturias aragon navarra galicia castilla santiago monterrey puebla
  toluca morelos hidalgo juarez cancun tulum carmen guadalupe veracruz oaxaca durango tampico laredo mexico correa correas santander`.split(/\s+/),
);

/** «la coach Xiomara», «Ana de recepción», «la otra Ana», «clínica Carmen»: alguien más o un lugar. */
const PUESTOS = `(?:coach|maestr[ao]|profe(?:sora?)?|instructora?|gerente|gerencia|recepcion|recepcionista|administracion|administradora?|encargad[ao]|duen[ao]|soci[ao]|doctora?|dra?|suplente|titular|fisio|fisioterapeuta|terapeuta|masajista|nutriologa|enfermer[ao]|limpieza|intendencia|staff|equipo|caja|cajer[ao]|becari[ao]|practicante|mantenimiento|plomer[ao]|tecnic[ao]|electricista|contadora?|proveedora?|chofer|nuev[ao]|otr[ao]|hij[ao]|herman[ao]|mama|papa|espos[ao]|novi[ao]|amig[ao]|prim[ao]|ti[ao]|sobrin[ao]|calle|avenida|av|colonia|plaza|playa|parque|torre|hotel|hospital|clinica|residencial|fraccionamiento|sucursal|santa|santo|virgen|escuela|colegio)(?:s|es)?`;
const ARTICULOS = '(?:(?:de|del|la|las|los|el|una?|nuestra|mi)\\s+)*';
const PUESTO_ANTES = new RegExp(`(?<![\\p{L}\\p{N}])${PUESTOS}[.,]?\\s+${ARTICULOS}$`, 'u');
const PUESTO_DESPUES = new RegExp(`^\\s*[,(–-]?\\s*${ARTICULOS}${PUESTOS}(?![\\p{L}\\p{N}])`, 'u');

/** Palabras que pueden ir con mayúscula junto a su nombre sin ser parte de otro. Cualquier otra puede serlo, y no se toca. */
const NO_ES_NOMBRE: ReadonlySet<string> = new Set(
  `de del la las los el y e no si ya le les lo se me su sus una en con sin por para que al pero porque cuando como tambien hoy ayer solo ok bien
  sra srta senora senorita alumna clienta clase clases prueba bono pago reserva apoyo lugar turno cambio motivo nota favor
  falto faltaron vino vinieron llego llegaron aviso avisaron cancelo cancelaron pagaron aparto reservo pidio cubrio tomo dijo
  atendio ayudo recibio`.split(/\s+/),
);
/** Lo que puede seguir a su nombre en minúsculas. Cualquier otra palabra puede ser su segundo nombre o un apellido («Fernanda maría»). */
const SIGUE_LA_FRASE = /^[^\S\n]+(?:(?:que|no|ya|si|se|le|les|lo|me|nos|a|al|el|en|con|sin|por|para|porque|pero|cuando|como|ni|hoy|ayer|tarde|temprano|tambien|tampoco|nunca|siempre|desde|hasta|una|dos|tres|cuatro)(?![\p{L}\p{N}])|de \d)/u;
const OTRA_PALABRA = /^[^\S\n]+\p{L}/u;
const ENLACE = '(?:(?:de|del|la|las|los|el|y|e)[^\\S\\n]+)*';
const ANTES = new RegExp(`(?<![\\p{L}\\p{N}])(\\p{L}[\\p{L}\\p{N}'’-]*)(\\.?)[^\\S\\n]+${ENLACE}$`, 'iu');
const DESPUES = new RegExp(`^[^\\S\\n]+${ENLACE}(\\p{L}[\\p{L}\\p{N}'’-]*)`, 'iu');
const conMayuscula = (p: string) => p[0] !== p[0].toLowerCase();

/** ¿Tiene junto otro nombre? Un punto, una coma o un paréntesis lo separan. */
function juntoAOtroNombre(antes: string, despues: string): boolean {
  if (/(?:[\p{L}\p{N}][-‐‑–'’._\u200b]|[@._])$/u.test(antes) || /^(?:[-‐‑–'’._\u200b]?[\p{L}\p{N}]|@|_)/u.test(despues)) return true;
  const ajena = (p: string) => conMayuscula(p) && !NO_ES_NOMBRE.has(plegar(p).plano);
  const a = ANTES.exec(antes);
  // Con punto, solo una abreviatura («Ma. del Carmen», «J. Xiomara») sigue siendo del nombre.
  if (a && (a[2] === '' || a[1].length <= 3) && ajena(a[1])) return true;
  const d = DESPUES.exec(despues);
  return d !== null && ajena(d[1]);
}

/*
 * Lo que deja claro que una palabra suelta es una persona: quién hizo algo o a quién se le hizo. Lo débil también se dice de
 * cosas y lugares, y no alcanza para dos apellidos sin su nombre. «se pagó» o «se canceló» no dicen nada: es la clase.
 * Los verbos que sin acento son también una cosa
 * («aviso», «pago», «apoyo») cuentan solo con él. «de», «por», «en», «con» o «para» no dicen nada: «Bono por Reyes».
 */
const palabra = '(?<![\\p{L}\\p{N}])';
const fin = '(?![\\p{L}\\p{N}])';
const ANTES_FUERTE = new RegExp(`${palabra}(?:avisó|avisaron|llam[óo]|escribi[óo]|contest[óo]|se (?:enferm|lastim|lesion)[óo]|sra\\.?|srta\\.?|señora|señorita|doña|alumna|clienta|(?:cubri[óo]?|cubrí|cubrir|suplió|sustituy[óo]|atendi[óo]?|atendí|atender|apoyó|apoyé|apoyar|ayudó|ayudé|ayudar|avisó|avisar(?:le)?|llam[óo]|llamar(?:le)?|cobró|cobrar(?:le)?) a)\\s+$`, 'u');
const ANTES_DEBIL = new RegExp(`${palabra}(?:falt[óo]|lleg[óo]|vino|ven[íi]a|asisti[óo]|faltaron|llegaron|vinieron|asistieron|l[oa]s?\\s+(?:pidi[óo]|pag[óo]|recogi[óo]|dio|dijo|autoriz[óo]|cancel[óo]|apart[óo]|reserv[óo]|tom[óo])|les?\\s+(?:deb\\p{L}+|di|dio|dimos|dieron|cobr\\p{L}+|pag\\p{L}+|regal\\p{L}+|devolv\\p{L}+)(?:\\s+\\$?[\\d.,]+(?:\\s+(?:clases?|pesos))?)? a)\\s+$`, 'u');
const MODO = '^\\s+(?:(?:ya|sí|si|no|nunca|tampoco|también|tambien|casi)\\s+){0,2}(?:(?:me|nos|lo|la|le|les)\\s+){0,2}';
const DESPUES_FUERTE = new RegExp(`${MODO}(?:avisó|llamó|canceló|pidi[óo]|pagó|reserv[óo]|apartó|escribi[óo]|contest[óo]|dijo|pregunt[óo]|confirm[óo]|quiso|se\\s+(?:enferm|lastim|lesion|sinti)[óo])${fin}(?!\\s+(?:nadie|nada|ninguna))`, 'u');
const DESPUES_DEBIL = new RegExp(`${MODO}(?:falt[óo]|vino|ven[íi]a|viene|lleg[óo]|cancelo)${fin}(?!\\s+(?:nadie|nada|ninguna))`, 'u');
const HIZO = [DESPUES_FUERTE, DESPUES_DEBIL];
/** Donde empieza una frase: «viaje a León canceló» no dice que canceló León. */
const EMPIEZA = new RegExp(`(?:^|[.,;:!?¡¿("«\\n]|${palabra}(?:que|porque|pero|cuando|si|como|pues))\\s*$`, 'u');
function esPersona(antes: string, despues: string): 'fuerte' | 'debil' | null {
  const [a, d] = [antes.toLowerCase(), despues.toLowerCase()];
  const empieza = EMPIEZA.test(a);
  if (ANTES_FUERTE.test(a) || (empieza && DESPUES_FUERTE.test(d))) return 'fuerte';
  return ANTES_DEBIL.test(a) || (empieza && DESPUES_DEBIL.test(d)) ? 'debil' : null;
}

const JUNTO_A_NUMERO = { antes: /(?:\d\S*|(?<!\p{L})primero)\s+(?:de\s+)?$/iu, despues: /^\.?\s+(?:del?\s+)?\d/ };
const LOS_DIAS = [...MESES, ...DIAS].map(corta).join('|');
/** «Lun, Mar», «Mar/Mié». */
const EN_LISTA = { antes: new RegExp(`(?:${LOS_DIAS})\\p{L}*\\.?\\s*(?:[,/–-]|y|a|al)\\s*$`, 'u'), despues: new RegExp(`^\\.?\\s*(?:[,/–-]|(?:y|a|al)\\s)\\s*(?:${LOS_DIAS})`, 'u') };
const DEL_DIA = new RegExp(`^\\.?\\s+\\d{1,2}\\s+(?:de\\s+)?(?:${MESES.map(corta).join('|')})`, 'u');
/** «5 de abril», «mar 5 de enero», en minúsculas: una fecha segura, que ni se dice. */
const esFechaSegura = (antes: string, despues: string) => /(?<!\d)\d{1,2}\s+de\s+$/.test(antes) || DEL_DIA.test(despues);

/** Los 10 dígitos de su celular, escritos como dinero («$998…», «998….50») o con la forma de una fecha. */
const FECHA_CON_GUIONES = /(?<!\d)(?:(?:0?[1-9]|[12]\d|3[01])[\s./–—-](?:0?[1-9]|1[0-2])[\s./–—-](?:20)?\d\d|20\d\d[\s./–—-](?:0?[1-9]|1[0-2])[\s./–—-](?:0?[1-9]|[12]\d|3[01]))(?!\d)/;
const puedeSerCantidad = (hallado: string, antes: string, despues: string) => /(?:\$\s*|\d[.,])$/.test(antes) || /^[.,]\d/.test(despues) || FECHA_CON_GUIONES.test(hallado);
const SEP = '[\\s().\\-‐‑–—/·_]{0,3}';

export type Motivo = {
  limpio: string;
  /** Su nombre, su correo o su celular, o algo que puede serlo, se quedó en `limpio`. */
  sigue: boolean;
};
type Tramo = { de: number; a: number };
type Quitar = Tramo & { por: string };

/** Su correo y su celular. Devuelve el texto con ellos tapados, del mismo largo, para que no estorben al buscar su nombre. */
function sinContactos(t: string, q: QuienEra, suyas: readonly string[], quitar: Quitar[], sigue: () => void): string {
  let x = t;
  const tapar = ({ de, a }: Tramo) => (x = x.slice(0, de) + '\u0001'.repeat(a - de) + x.slice(a));
  const correo = plegar(q.escrito.email).plano;
  for (const m of t.matchAll(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]*[\p{L}\p{N}]/gu)) {
    const tramo = { de: m.index, a: m.index + m[0].length };
    const este = plegar(m[0]).plano;
    if (este === correo) quitar.push({ ...tramo, por: BORRADO });
    // Otro correo que trae su nombre o el principio del suyo puede ser otro de ella.
    else if (este.includes(correo.split('@')[0]) || suyas.some((p) => (p.length > 2 ? este.includes(p) : pieza(este).includes(p)))) sigue();
    tapar(tramo);
  }
  const diez = q.escrito.diez;
  if (!diez) return x;
  const deLlamar = new RegExp(`(?<!\\d)(?:(?:\\+|00)52${SEP}(?:1${SEP})?|(52${SEP}(?:1${SEP})?|01${SEP}|04[45]${SEP}))?(\\(?${[...diez].join(SEP)})(?!\\d)`, 'g');
  for (const m of x.matchAll(deLlamar)) {
    const a = m.index + m[0].length;
    // «(998 111 5530)»: el paréntesis es del texto. «(998) 111 5530»: es del celular.
    const suyo = m[2].startsWith('(') && !m[2].includes(')') ? m[2].slice(1) : m[2];
    if (puedeSerCantidad(suyo, x.slice(0, m.index), x.slice(a))) sigue();
    // Un «52» o un «01» aparte puede ser una cantidad o un día de al lado.
    else quitar.push({ de: m[1] && /\D/.test(m[1]) ? a - suyo.length : m.index + (m[1] || m[0].startsWith('+') || m[0].startsWith('00') ? 0 : m[0].length - suyo.length), a, por: BORRADO });
    tapar({ de: m.index, a });
  }
  // Sus dígitos dentro de otros o separados con comas, o su celular sin la lada.
  for (const m of x.matchAll(/\d(?:[\s().,\-‐‑–—/·_]{0,3}\d)+/g)) {
    const n = m[0].replace(/\D/g, '');
    if (n.includes(diez) || n.endsWith(diez.slice(-7))) sigue();
  }
  return x;
}

/** ¿`x` va en ese orden dentro de `en`? `seguido`: además, sin saltarse ninguna. */
const enOrden = (x: readonly string[], en: readonly string[]) => { let i = 0; for (const p of en) if (p === x[i]) i++; return i === x.length; };
const seguido = (x: readonly string[], en: readonly string[]) => en.some((_, i) => x.every((p, k) => en[i + k] === p));

/**
 * Un motivo sin su nombre, su correo ni su celular. Ningún número ni fecha cambia, y nunca se corta: si con «Alumna borrada»
 * no cabe, en su lugar va «…». Cada mención se decide por separado:
 * - nombre y apellido juntos, en su orden: se quitan;
 * - una sola palabra suya, o varias sin su primer nombre: solo si el texto dice que es una persona (`esPersona`);
 * - con duda (otra persona, un lugar, una fecha, una palabra cualquiera): se queda, y `sigue` lo dice.
 */
export function limpiaMotivo(texto: string, q: QuienEra, esDeOtra: (hallado: string) => boolean = () => false): Motivo {
  const t = texto.normalize('NFC');
  let sigue = false;
  const dudar = () => { sigue = true; };
  const quitar: Quitar[] = [];
  const nombre = pieza(q.escrito.nombre);
  const suyas = [...new Set(nombre.filter((p) => p.length >= 2 && !PARTICULAS.has(p)))];
  const x = sinContactos(t, q, suyas, quitar, dudar);

  // «García-López» y «O'Brien» también se escriben pegados: «Obrien».
  const pegadas = new Set(q.escrito.nombre.split(/\s+/).map(pieza).filter((p) => p.length > 1).map((p) => p.join('')));
  const conEnie = (s: string) => s.normalize('NFC').toLowerCase().replace(/[^ñ]/gu, (l) => plegar(l).plano);
  const conSuEnie = new Set(q.escrito.nombre.split(/[^\p{L}\p{M}\p{N}]+/u).map(conEnie));

  const { plano, lugar } = plegar(x);
  const en = (i: number) => lugar[i] ?? x.length;
  type Palabra = { p: string; de: number; a: number; escrito: string };
  const palabras: Palabra[] = [...plano.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => { const [de, a] = [en(m.index), en(m.index + m[0].length)]; return { p: m[0], de, a, escrito: x.slice(de, a) }; });
  const esSuya = (p: string) => suyas.includes(p) || pegadas.has(p);
  const unidas = (a: Palabra, b: Palabra) => /^(?:[^\S\n\u0001]+|[\u200b-\u200d\u2060\u00ad]|[-‐‑–'’´`ʼ])$/u.test(x.slice(a.a, b.de));

  const mira = (r: Palabra[]) => {
    const { de } = r[0];
    const { a } = r.at(-1)!;
    const [antes, escrito, despues] = [x.slice(0, de), x.slice(de, a), x.slice(a)];
    const [antesP, despuesP] = [plegar(antes).plano, plegar(despues).plano];
    const ps = r.map((w) => w.p);
    // Una letra sola («De la O», «O'Brien») no cuenta como otra palabra.
    const sinParticulas = r.filter((w) => !PARTICULAS.has(w.p));
    const largas = sinParticulas.filter((w) => w.p.length > 1);
    const propias = largas.length > 0 ? largas : sinParticulas;
    const unaPegada = r.length === 1 && pegadas.has(ps[0]);
    const completo = r.length === nombre.length && ps.every((p, i) => p === nombre[i]);
    // Solas, sus partículas no son su nombre; pero «Avisó Le» sí puede serlo.
    if (largas.length === 0 && !conMayuscula(r.at(-1)!.escrito)) return;
    if (propias.length === 0) {
      // «Le debemos $250», al empezar, no la menciona; «Clase con Le», con mayúscula a media frase, sí puede.
      const deSuApellido = ps.some((p) => p === nombre.at(-1) || (nombre.includes(p) && !DE_TODOS.has(p)));
      if (conMayuscula(escrito) && deSuApellido && (!/(?:^|[.:;!?¡¿(«"\n])\s*$/.test(antes) || esPersona(antes, despues))) dudar();
      return;
    }
    const mayusculas = escrito === escrito.toUpperCase() && escrito.length > 1;
    const deFecha = propias.some((w) => esFecha(w.p)) || (mayusculas && ps.some(esFecha));
    if (propias.every((w) => !conMayuscula(w.escrito)) && propias.every((w) => esFecha(w.p)) && esFechaSegura(antesP, despuesP)) return;
    if (!unaPegada && !(propias.length === 1 ? seguido(ps, nombre) : enOrden(ps, nombre))) return dudar();
    if (!completo && !unaPegada && propias.some((w) => !conSuEnie.has(conEnie(w.escrito)))) return dudar();
    // «Vino Ana Dos: $500» (Ana Dos Santos): el «Dos» puede ser una cantidad.
    if (!completo && esFecha(ps.at(-1)!) && r.length > 1) return dudar();
    if (deFecha && (JUNTO_A_NUMERO.antes.test(antesP) || JUNTO_A_NUMERO.despues.test(despuesP) || EN_LISTA.antes.test(antesP) || EN_LISTA.despues.test(despuesP))) return dudar();
    if (juntoAOtroNombre(antes, despues) || PUESTO_ANTES.test(antesP) || PUESTO_DESPUES.test(despuesP) || esDeOtra(escrito)) return dudar();
    const persona = esPersona(antes, despues);
    const esComun = (w: Palabra) => COMUNES.has(w.p) || esFecha(w.p);
    // Una sola palabra, o varias sin su primer nombre: «Hernández», «Santa Cruz», «José Hernández».
    const sinSuNombre = propias.length === 1 || !(ps.includes(nombre[0]) || unaPegada);
    if (sinSuNombre) {
      if (propias.every(esComun) || ps.includes('san') || persona === null || (propias.length > 1 && persona !== 'fuerte')) return dudar();
      if (OTRA_PALABRA.test(despuesP) && !SIGUE_LA_FRASE.test(despuesP) && !HIZO.some((v) => v.test(despues.toLowerCase()))) return dudar();
    }
    if (propias.length === 1) {
      if (!conMayuscula(propias[0].escrito)) return dudar();
    } else {
      // Sin mayúsculas, o todo en mayúsculas, no hay seña de que «flores» o «abril» sean su apellido.
      const sinSena = propias.filter((w) => mayusculas || !conMayuscula(w.escrito));
      if (sinSena.some(esComun) || (mayusculas && ps.some(esFecha))) return dudar();
      if (!mayusculas && sinSena.length > 0 && !persona && !(completo && propias.length > 2)) return dudar();
      if (deFecha && esFecha(ps[0]) && /(?<!\p{L})(?:en|de|del|desde|hasta|para)\s+$/u.test(antesP)) return dudar();
    }
    quitar.push({ de, a, por: NOMBRE_BORRADA });
  };

  for (let i = 0; i < palabras.length; i++) {
    const w = palabras[i];
    // «Ana2», «AnaLópez»: pegado a otra cosa.
    if (!esSuya(w.p) && !nombre.includes(w.p)) {
      const sinNumero = w.p.replace(/\d+/g, '');
      if ((sinNumero !== w.p && suyas.includes(sinNumero)) || nombre.some((_, k) => nombre.some((__, n) => n > k && suyas.includes(nombre[k]) && suyas.includes(nombre[n]) && nombre.slice(k, n + 1).join('') === w.p))) dudar();
      // Guardada «Anasofía» y escrito «Ana Sofía».
      else if (palabras[i + 1] && suyas.includes(w.p + palabras[i + 1].p)) dudar();
      continue;
    }
    const sigueSuya = palabras[i + 1] && unidas(w, palabras[i + 1]) && esSuya(palabras[i + 1].p) && seguido([w.p, palabras[i + 1].p], nombre);
    if (!esSuya(w.p) && !PARTICULAS.has(w.p) && !sigueSuya) continue;
    // La mención más larga: sus palabras y las partículas de en medio. «y» une a dos personas, salvo en su apellido.
    let j = i;
    while (j + 1 < palabras.length && unidas(palabras[j], palabras[j + 1])) {
      const p = palabras[j + 1].p;
      const suSiguiente = seguido([palabras[j].p, p], nombre);
      if (!(esSuya(p) || suSiguiente || (PARTICULAS.has(p) && p !== 'y' && p !== 'e'))) break;
      j++;
    }
    let r = palabras.slice(i, j + 1);
    const i2 = j;
    // Las partículas de las orillas son suyas solo con mayúscula y si así va su apellido («Avisó De la Cruz», «Mai Le»).
    while (r.length > 1 && PARTICULAS.has(r[0].p) && !(conMayuscula(r[0].escrito) && seguido(r.map((y) => y.p), nombre))) r = r.slice(1);
    while (r.length > 1 && PARTICULAS.has(r.at(-1)!.p) && !(conMayuscula(r.at(-1)!.escrito) && seguido(r.map((y) => y.p), nombre))) r = r.slice(0, -1);
    mira(r);
    i = i2;
  }

  if (quitar.length === 0) return { limpio: texto, sigue };
  quitar.sort((m, n) => m.de - n.de);
  const con = (por: (m: Quitar) => string) => {
    let desde = 0;
    return quitar.map((m) => { const antes = t.slice(desde, m.de); desde = m.a; return antes + por(m); }).join('') + t.slice(desde);
  };
  const limpio = con((m) => m.por);
  return { limpio: [...limpio].length > NOTA_MAX ? con(() => '…') : limpio, sigue };
}

/**
 * ¿El nombre encontrado puede ser el de esta otra persona? Sí, si ella lleva todas esas palabras, juntas o separadas:
 * «María José» también es «Mariajosé», y «Anasofía», «Ana Sofía».
 */
export function puedeSerDe(hallado: string, otra: string): boolean {
  const sinParticulas = (x: string[]) => x.filter((p) => !PARTICULAS.has(p));
  const suyas = new Set([pieza(otra), sinParticulas(pieza(otra))].flatMap((x) => x.flatMap((_, i) => x.slice(i).map((__, n) => x.slice(i, i + n + 1).join('')))));
  /** ¿Todas sus palabras, solas o juntando las que siguen, son de la otra? */
  const caben = (x: string[]): boolean => x.length === 0 || x.some((_, n) => suyas.has(x.slice(0, n + 1).join('')) && caben(x.slice(n + 1)));
  const palabras = sinParticulas(pieza(hallado));
  return palabras.length > 0 && (caben(palabras) || caben(pieza(hallado)));
}
