export type InstallDevice = 'iphone' | 'android';

/**
 * En qué aparato se instala, para enseñar sus pasos (lectura 14). null: ya instalada, computadora u otro aparato,
 * o un navegador donde esos pasos no sirven: Chrome y Firefox de iPhone (CriOS, FxiOS) y los que abren Instagram
 * o Facebook (Instagram, FBAN, FBAV). Un iPad con iPadOS 13 o más se anuncia como Mac: con el agente de usuario
 * no se distingue, así que da null.
 */
export function installDevice(userAgent: string, installed: boolean): InstallDevice | null {
  if (installed) return null;
  if (/CriOS|FxiOS|Instagram|FBAN|FBAV/.test(userAgent)) return null;
  if (/iPhone|iPod/.test(userAgent)) return 'iphone';
  if (/Android/.test(userAgent)) return 'android';
  return null;
}

/** Un paso: lo que hace («Toca»), lo que toca (va en negritas) y dónde está. */
export type InstallStep = { verbo: string; que: string; donde: string };

/** El nombre de la acción en iOS 26 (2026-12-04; antes «Agregar a inicio»). */
const IPHONE_AGREGAR = 'Agregar a pantalla de inicio';

/** Los pasos de cada aparato (`instalar` de WAqhy… y `inst2f` del 2f). Los íconos los pone la pieza (pon-luma.tsx). */
export const INSTALL_STEPS: Record<InstallDevice, InstallStep[]> = {
  iphone: [
    { verbo: 'Toca', que: '•••', donde: 'Abajo, junto a la dirección' },
    { verbo: 'Elige', que: 'Compartir', donde: 'Se abre una lista' },
    { verbo: 'Toca', que: IPHONE_AGREGAR, donde: 'Baja un poco en la lista' },
    { verbo: 'Toca', que: 'Agregar', donde: 'Deja encendido «Abrir como app web»' },
  ],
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
  texto: `Baja hasta el final y toca «Editar acciones». Ahí activa «${IPHONE_AGREGAR}»: desde entonces te aparece en la lista.`,
};

/** «En iPhone · 4 toques». */
export function installLead(device: InstallDevice): string {
  return `${device === 'iphone' ? 'En iPhone' : 'En Android'} · ${INSTALL_STEPS[device].length} toques`;
}

/** Lo que enseña `/instalar` (pantalla E del 2f). */
export type InstalarCaso = 'ya' | 'iphone' | 'otra-app' | 'android' | 'computadora';

/**
 * El caso de `/instalar`. Un iPhone dentro de otra app (Instagram, Facebook) o en Chrome o Firefox de iPhone: primero
 * Safari. Android dentro de Facebook cae en `android`: el dibujo solo tiene el caso de iPhone, y ahí los pasos del menú
 * son los que hay. Un iPad nuevo se anuncia como Mac: le sale el QR, como a una computadora.
 */
export function instalarCaso(userAgent: string, installed: boolean): InstalarCaso {
  if (installed) return 'ya';
  const iphone = /iPhone|iPod/.test(userAgent);
  if (iphone && /CriOS|FxiOS|Instagram|FBAN|FBAV|FBIOS/.test(userAgent)) return 'otra-app';
  if (iphone) return 'iphone';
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
