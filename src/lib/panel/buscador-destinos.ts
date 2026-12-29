import { AVISOS_HREF, partesDe } from '@/components/shell/nav-items';
import { gruposPara, type GrupoAjustes } from '@/lib/panel/ajustes-registro';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { SearchItem } from '@/lib/search';

type Destino = {
  /** Lo que dice a la derecha: el dibujo del buscador (`BU5`, fuente\p5-linea.js:302-305). */
  pista?: string;
  /** Palabras que también lo encuentran y no se ven (lo que antes decía su frase, o como lo llama la gente). */
  palabras?: readonly string[];
};

/**
 * Cada destino por su dirección (renombrar uno no le quita su frase). Los del dibujo que todavía no tienen pantalla
 * entran aquí, por su dirección, cuando la tengan: Caja «Los cobros de hoy», El horario
 * de siempre «Ajustes · las clases», Paquetes «Ajustes · lo que vendes» y Políticas «Ajustes · las reglas».
 */
const DESTINOS: Readonly<Record<string, Destino>> = {
  '/panel': { pista: 'Tu día de un vistazo' },
  '/panel/alumnas': { pista: 'Sus fichas y sus paquetes' },
  '/panel/reportes': { pista: 'Cómo va el estudio' },
  '/panel/ajustes': { palabras: ['configuración'] },
  '/panel/estudio': { pista: 'Tu página · contacto, dirección y redes', palabras: ['teléfono', 'whatsapp', 'horario', 'correo'] },
  '/panel/equipo': { pista: 'Tu página · las fichas', palabras: ['coaches', 'fundadoras', 'instructoras', 'bio'] },
  '/panel/galeria': { pista: 'Tu página · las fotos' },
  '/panel/publicar': { pista: 'Tu página · mandar los cambios', palabras: ['revisar'] },
  '/panel/usuarios': { pista: 'Ajustes · quién entra y qué puede hacer', palabras: ['usuarios', 'cuentas', 'puestos', 'accesos'] },
  '/panel/mi-perfil': { pista: 'Tu foto y tu presentación', palabras: ['bio', 'certificación'] },
  [AVISOS_HREF]: { pista: 'Lo que te espera', palabras: ['notificaciones', 'campanita'] },
  '/panel/cuenta': { pista: 'Tus datos y tu contraseña', palabras: ['cerrar sesión', 'salir', 'tamaño de la letra'] },
};

const CLASES = '/panel/clases';
const MI_PERFIL = '/panel/mi-perfil';
const CUENTA = '/panel/cuenta';

const minuscula = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * La frase de la derecha. Un renglón de Ajustes sin frase propia sigue a su grupo, como los dibujados: los de «Tu página»
 * dicen «Tu página · su nombre»; los demás, «Ajustes · su grupo» («Ajustes · las clases»).
 */
export function pistaDe(href: string, etiqueta: string, grupo?: GrupoAjustes): string | undefined {
  const propia = DESTINOS[href]?.pista;
  if (propia) return propia;
  if (!grupo) return undefined;
  return grupo === 'Tu página' ? `Tu página · ${minuscula(etiqueta)}` : `Ajustes · ${minuscula(grupo)}`;
}

function seccion(etiqueta: string, href: string, grupo?: GrupoAjustes, pista = pistaDe(href, etiqueta, grupo)): SearchItem {
  const palabras = DESTINOS[href]?.palabras;
  return { kind: 'seccion', label: etiqueta, href, ...(pista ? { hint: pista } : {}), ...(palabras ? { keywords: palabras } : {}) };
}

/**
 * Lo que el buscador ofrece sin preguntarle al servidor (spec del panel §5: sus destinos siguen al menú). En el orden del
 * dibujo: las partes del menú, los renglones de Ajustes por grupo, Mi perfil, Avisos y Cuenta. «Ajustes» va con las
 * partes, sin frase a la derecha (el dibujo no lo trae).
 */
export function destinosDeBusqueda(perms: ReadonlySet<PermissionKey>): SearchItem[] {
  const partes = partesDe(perms);
  // Clases: la misma dirección con dos frases. Quien no ve todas las clases tiene «Mis clases»: las que da.
  const parte = (p: (typeof partes)[number]) =>
    seccion(p.etiqueta, p.href, undefined, p.href === CLASES ? (perms.has('clases.ver_todas') ? 'El día, la semana y la lista' : 'Las que das y su lista') : undefined);
  const de = (href: string) => partes.filter((p) => p.href === href).map(parte);
  return [
    ...partes.filter((p) => p.href !== MI_PERFIL && p.href !== CUENTA).map(parte),
    // En el orden de la página de Ajustes (GRUPOS_AJUSTES): «Tu página» primero (duda 24).
    ...gruposPara(perms).flatMap((g) => g.renglones.map((r) => seccion(r.etiqueta, r.href, g.grupo))),
    ...de(MI_PERFIL),
    seccion('Avisos', AVISOS_HREF),
    ...de(CUENTA),
  ];
}

/** Además de secciones, encuentra personas: solo entonces hace falta pedir la lista. */
export function buscaPersonas(perms: ReadonlySet<PermissionKey>) {
  return perms.has('equipo.editar') || perms.has('cuentas.gestionar');
}
