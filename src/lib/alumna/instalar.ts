/**
 * El aparato donde se instala, que decide los pasos. En iPhone cambian con la versión de Safari (D-62; crítica 1,
 * `DIBUJO-l` §5): 27, 26, 18 o anterior, e `ios` si la versión no se conoce (19 a 25). El iPad solo lo distingue el
 * navegador (se anuncia como Mac y su pantalla se toca): ese caso es de `/instalar` (`InstalarCaso`).
 */
export type InstallDevice = 'ios27' | 'ios26' | 'ios18' | 'ios' | 'android';
/** Los que llevan los pasos con su pedazo de pantalla (`.gl-pasos` de la crítica 1): iPhone e iPad. */
export type IphoneDevice = Exclude<InstallDevice, 'android'> | 'ipad';

/** Lo que abren Instagram y Facebook por dentro. */
const INSTAGRAM_O_FACEBOOK = /Instagram|FBAN|FBAV|FBIOS/;

/**
 * Lo demás de iPhone que no es Safari: navegadores (Chrome, Firefox, Edge, Opera, Opera GX, Brave, DuckDuckGo, la app de Google) y apps
 * que abren la página por dentro (TikTok, Threads, LinkedIn, Snapchat, Pinterest). Varios copian el «Version/» de Safari.
 */
const OTROS_DE_IPHONE = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|OPX\/|Brave|GSA\/|DuckDuckGo|Ddg\/|musical_ly|trill|BytedanceWebview|Barcelona|LinkedInApp|Snapchat|Pinterest/;

/**
 * Los pasos de un iPhone, por la versión de Safari («Version/27.0»), o null si no es Safari o no la dice: ahí, primero
 * Safari. El «iPhone OS 18_x» no sirve: Safari lo dejó congelado. De la 18 pasó a la 26: una de en medio no se conoce.
 */
function iosDe(userAgent: string): Exclude<InstallDevice, 'android'> | null {
  const version = Number(/Version\/(\d+)/.exec(userAgent)?.[1]);
  if (Number.isNaN(version) || INSTAGRAM_O_FACEBOOK.test(userAgent) || OTROS_DE_IPHONE.test(userAgent)) return null;
  if (version >= 27) return 'ios27';
  if (version === 26) return 'ios26';
  if (version <= 18) return 'ios18';
  return 'ios';
}

/**
 * ¿Es un iPad? El viejo dice «iPad»; desde iPadOS 13 se anuncia como Mac, pero su pantalla se toca (`maxTouchPoints > 1`,
 * como `push-cliente.ts`). Una Mac da 0. En el servidor no se sabe el toque: ahí `toques` es 0.
 */
export function esIPad(userAgent: string, toques: number): boolean {
  return /iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && toques > 1);
}

/**
 * En qué aparato se ofrece la hoja «Pon LÜMA en tu inicio» de Reserva hecha (lectura 14). null: ya instalada,
 * computadora, iPad (la hoja no está dibujada en iPad; su página sí, `instalarCaso`) o un navegador donde esos pasos no sirven.
 */
export function installDevice(userAgent: string, installed: boolean): InstallDevice | null {
  if (installed) return null;
  if (/iPhone|iPod/.test(userAgent)) return iosDe(userAgent);
  if (/Android/.test(userAgent)) return INSTAGRAM_O_FACEBOOK.test(userAgent) ? null : 'android';
  return null;
}

/** Un paso de Android: lo que hace («Toca»), lo que toca (va en negritas) y dónde está. El ícono lo pone la pieza. */
export type InstallStep = { verbo: string; que: string; donde: string };

/** El nombre de la acción en el iPhone en español de México (D-62). */
const IPHONE_AGREGAR = 'Agregar a Inicio';

/** Android, como estaba (la crítica 1 no lo cambia). */
export const ANDROID_STEPS: InstallStep[] = [
  { verbo: 'Toca', que: 'los tres puntos', donde: 'Arriba, a la derecha' },
  { verbo: 'Elige', que: 'Agregar a pantalla principal', donde: 'En algunos teléfonos dice «Instalar app»' },
  { verbo: 'Toca', que: 'Instalar', donde: 'Queda junto a tus otras apps' },
];

/** Los íconos de la barra de Safari: las tres líneas (27), los tres puntos (26) y Compartir. */
export type IconoSafari = 'lineas' | 'puntos' | 'compartir';

/**
 * Lo que se toca, como se ve en la pantalla (`.gl-ped` de mas-3e-l.css): uno o dos círculos de la barra, un renglón del
 * menú con su ícono y su nombre, el círculo «Ver más» o el botón «Agregar».
 */
export type Pedazo =
  | { tipo: 'circulos'; iconos: IconoSafari[] }
  | { tipo: 'menu'; icono: 'compartir' | 'agregar'; texto: string }
  | { tipo: 'ver-mas' }
  | { tipo: 'agregar' };

/** Un paso de iPhone o iPad: lo que hace, con lo que toca en negritas (`{ b }`), dónde está ('' sin renglón) y su pedazo. */
export type PasoIphone = { que: (string | { b: string })[]; donde: string; pedazo: Pedazo };

const b = (t: string) => ({ b: t });
const VER_MAS: PasoIphone = { que: ['Toca ', b('Ver más')], donde: 'El último círculo, abajo', pedazo: { tipo: 'ver-mas' } };
const VER_MAS_SI_SALE: PasoIphone = { ...VER_MAS, donde: 'Si te sale' };
const AGREGAR_A_INICIO: PasoIphone = { que: ['Toca ', b(IPHONE_AGREGAR)], donde: 'Baja un poco en la lista', pedazo: { tipo: 'menu', icono: 'agregar', texto: IPHONE_AGREGAR } };
const AGREGAR: PasoIphone = { que: ['Toca ', b('Agregar')], donde: '', pedazo: { tipo: 'agregar' } };

/**
 * iOS 26 y 27: cada quien escoge su barra (Compacta, Abajo o Arriba) y la app no puede saber cuál. El paso 1 enseña los dos
 * íconos y ella toca el que vea (aprobado el 2026-12-15, `glbarra = 'dos'`); si ya tocó Compartir, salta al 3.
 */
const conElMenu = (menu: 'lineas' | 'puntos'): PasoIphone[] => [
  {
    que: ['Toca ', menu === 'lineas' ? 'las ' : 'los ', b(menu === 'lineas' ? 'tres líneas' : 'tres puntos'), ' o ', b('Compartir')],
    donde: 'El que veas en la barra',
    pedazo: { tipo: 'circulos', iconos: [menu, 'compartir'] },
  },
  { que: ['Elige ', b('Compartir')], donde: 'Si ya lo tocaste, sigue al 3', pedazo: { tipo: 'menu', icono: 'compartir', texto: 'Compartir' } },
  VER_MAS,
  AGREGAR_A_INICIO,
  AGREGAR,
];

/**
 * Los pasos de cada caso (`DIBUJO-l` §5). iOS 27 compacta está comprobado (capturas del usuario, 15 Pro Max, iOS 27.2.1);
 * los demás se programan como el dibujo y quedan para la prueba a mano (Decidido 6).
 */
export const PASOS_IPHONE: Record<IphoneDevice, PasoIphone[]> = {
  ios27: conElMenu('lineas'),
  ios26: conElMenu('puntos'),
  ios18: [
    { que: ['Toca ', b('Compartir')], donde: 'Abajo, al centro', pedazo: { tipo: 'circulos', iconos: ['compartir'] } },
    AGREGAR_A_INICIO,
    { ...AGREGAR, donde: 'Arriba, a la derecha' },
  ],
  ios: [
    { que: ['Busca ', b('Compartir')], donde: 'En la barra, en las tres líneas o en los tres puntos', pedazo: { tipo: 'circulos', iconos: ['compartir'] } },
    VER_MAS_SI_SALE,
    AGREGAR_A_INICIO,
    AGREGAR,
  ],
  ipad: [
    { que: ['Toca ', b('Compartir')], donde: 'Arriba, a la derecha', pedazo: { tipo: 'circulos', iconos: ['compartir'] } },
    VER_MAS_SI_SALE,
    AGREGAR_A_INICIO,
    AGREGAR,
  ],
};

/** «¿No te aparece…?» de iPhone: la acción viene apagada en algunos iPhone. */
export const NO_APARECE = {
  pregunta: `¿No te aparece «${IPHONE_AGREGAR}»?`,
  titulo: 'Está al final de la lista',
  texto: 'Baja hasta el final y toca «Editar acciones». Ahí agrégala: desde entonces te aparece en la lista.',
};

/** «En iPhone · 5 toques», «En iPad · 4 toques», «En Android · 3 toques». */
export function installLead(device: InstallDevice | 'ipad'): string {
  const n = device === 'android' ? ANDROID_STEPS.length : PASOS_IPHONE[device].length;
  return `${device === 'android' ? 'En Android' : device === 'ipad' ? 'En iPad' : 'En iPhone'} · ${n} toques`;
}

/** Lo que enseña `/instalar` (pantalla E del 2f): los pasos del aparato, u otra cosa. */
export type InstalarCaso = InstallDevice | 'ipad' | 'ya' | 'otra-app' | 'computadora';

/**
 * El caso de `/instalar`. Un iPhone o un iPad dentro de otra app, en un navegador que no es Safari o sin versión que leer:
 * primero Safari. Android dentro de Facebook cae en `android`. `toques`: `navigator.maxTouchPoints` (0 en el servidor: ahí
 * un iPad nuevo da `computadora` y el navegador lo corrige al hidratar).
 */
export function instalarCaso(userAgent: string, installed: boolean, toques = 0): InstalarCaso {
  if (installed) return 'ya';
  if (/iPhone|iPod/.test(userAgent)) return iosDe(userAgent) ?? 'otra-app';
  if (esIPad(userAgent, toques)) return iosDe(userAgent) === null ? 'otra-app' : 'ipad';
  if (/Android/.test(userAgent)) return 'android';
  return 'computadora';
}

/** El aviso que lanza `CAPTURA_INSTALAR` cuando cambia algo (se puede instalar, o ya se instaló). */
export const EVENTO_INSTALABLE = 'luma-instalable';

/**
 * Guion en línea del layout de la alumna. Chrome de Android ofrece instalar una sola vez por carga
 * (`beforeinstallprompt`), a veces antes de que React tome la página: aquí se guarda en `window.__lumaInstalar` para
 * el botón «Instalar LÜMA» de `/instalar`. **Sin `preventDefault()`**: la barrita propia de Chrome sigue saliendo
 * (decidido por el usuario el 2026-12-04), y el evento guardado sirve igual para `prompt()`. Al instalar
 * (`appinstalled`), `window.__lumaInstalada`.
 */
export const CAPTURA_INSTALAR = `(function(w){w.addEventListener('beforeinstallprompt',function(e){w.__lumaInstalar=e;w.dispatchEvent(new Event('${EVENTO_INSTALABLE}'))});w.addEventListener('appinstalled',function(){w.__lumaInstalar=undefined;w.__lumaInstalada=true;w.dispatchEvent(new Event('${EVENTO_INSTALABLE}'))})})(window)`;
