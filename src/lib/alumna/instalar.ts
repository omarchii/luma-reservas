/**
 * El aparato donde se instala, que decide los pasos. En iPhone cambian con la versión de Safari (D-62): en la 27 el
 * primer botón es el menú de la página; en la 26, «•••»; en la 18 y las anteriores, Compartir está a la vista. `ios` es
 * un Safari con una versión que no se conoce (19 a 25): pasos generales.
 */
export type InstallDevice = 'ios27' | 'ios26' | 'ios18' | 'ios' | 'android';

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
function iosDe(userAgent: string): InstallDevice | null {
  const version = Number(/Version\/(\d+)/.exec(userAgent)?.[1]);
  if (Number.isNaN(version) || INSTAGRAM_O_FACEBOOK.test(userAgent) || OTROS_DE_IPHONE.test(userAgent)) return null;
  if (version >= 27) return 'ios27';
  if (version === 26) return 'ios26';
  if (version <= 18) return 'ios18';
  return 'ios';
}

/**
 * En qué aparato se instala, para enseñar sus pasos (lectura 14). null: ya instalada, computadora u otro aparato,
 * o un navegador donde esos pasos no sirven. Un iPad con iPadOS 13 o más se anuncia como Mac: con el agente de usuario
 * no se distingue, así que da null.
 */
export function installDevice(userAgent: string, installed: boolean): InstallDevice | null {
  if (installed) return null;
  if (/iPhone|iPod/.test(userAgent)) return iosDe(userAgent);
  if (/Android/.test(userAgent)) return INSTAGRAM_O_FACEBOOK.test(userAgent) ? null : 'android';
  return null;
}

/** Un paso: lo que hace («Toca»), lo que toca (va en negritas) y dónde está. */
export type InstallStep = { verbo: string; que: string; donde: string };

/** El nombre de la acción en el iPhone en español de México (D-62). */
const IPHONE_AGREGAR = 'Agregar a Inicio';
const AGREGAR_A_INICIO: InstallStep = { verbo: 'Toca', que: IPHONE_AGREGAR, donde: 'Baja un poco en la lista' };

/** iOS 26 y 27: el primer botón abre el menú donde está Compartir. Quien ya lo tiene a la vista (pestañas abajo o arriba) empieza ahí. */
const cuatroToques = (primero: InstallStep): InstallStep[] => [
  primero,
  { verbo: 'Elige', que: 'Compartir', donde: 'Si ya lo ves en la barra, empieza aquí' },
  AGREGAR_A_INICIO,
  { verbo: 'Toca', que: 'Agregar', donde: 'Deja encendido «Abrir como app web»' },
];

/** Los pasos de cada aparato (`gains` de la 3e). Los íconos los pone la pieza (pon-luma.tsx). */
export const INSTALL_STEPS: Record<InstallDevice, InstallStep[]> = {
  ios27: cuatroToques({ verbo: 'Toca', que: 'el menú de la página', donde: 'A la izquierda de la dirección' }),
  ios26: cuatroToques({ verbo: 'Toca', que: '•••', donde: 'Abajo, junto a la dirección' }),
  ios18: [
    { verbo: 'Toca', que: 'Compartir', donde: 'Abajo, al centro' },
    AGREGAR_A_INICIO,
    { verbo: 'Toca', que: 'Agregar', donde: 'Arriba, a la derecha' },
  ],
  ios: cuatroToques({ verbo: 'Toca', que: 'el menú de la página o •••', donde: 'Junto a la dirección' }),
  android: [
    { verbo: 'Toca', que: 'los tres puntos', donde: 'Arriba, a la derecha' },
    { verbo: 'Elige', que: 'Agregar a pantalla principal', donde: 'En algunos teléfonos dice «Instalar app»' },
    { verbo: 'Toca', que: 'Instalar', donde: 'Queda junto a tus otras apps' },
  ],
};

/** «¿No te aparece…?» de iPhone: la acción viene apagada en algunos iPhone. */
export const NO_APARECE = {
  pregunta: `¿No te aparece «${IPHONE_AGREGAR}»?`,
  titulo: 'Está al final de la lista',
  texto: 'Baja hasta el final y toca «Editar acciones». Ahí agrégala: desde entonces te aparece en la lista.',
};

/** «En iPhone · 4 toques». */
export function installLead(device: InstallDevice): string {
  return `${device === 'android' ? 'En Android' : 'En iPhone'} · ${INSTALL_STEPS[device].length} toques`;
}

/** Lo que enseña `/instalar` (pantalla E del 2f): los pasos del aparato, u otra cosa. */
export type InstalarCaso = InstallDevice | 'ya' | 'otra-app' | 'computadora';

/**
 * El caso de `/instalar`. Un iPhone dentro de otra app, en un navegador que no es Safari o sin versión que leer: primero
 * Safari. Android dentro de Facebook cae en `android`: el dibujo solo tiene el caso de iPhone, y ahí los pasos del menú
 * son los que hay. Un iPad nuevo se anuncia como Mac: le sale el QR, como a una computadora.
 */
export function instalarCaso(userAgent: string, installed: boolean): InstalarCaso {
  if (installed) return 'ya';
  if (/iPhone|iPod/.test(userAgent)) return iosDe(userAgent) ?? 'otra-app';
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
