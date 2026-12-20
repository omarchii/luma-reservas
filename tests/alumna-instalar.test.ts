import { describe, expect, it, vi } from 'vitest';
import { ANDROID_STEPS, CAPTURA_INSTALAR, EVENTO_INSTALABLE, NO_APARECE, PASOS_IPHONE, esIPad, installDevice, installLead, instalarCaso, type IphoneDevice } from '@/lib/alumna/instalar';

// Safari congela el «iPhone OS 18_x» del agente de usuario: la versión de verdad va en «Version/NN».
const safari = (os: string, version: string) => `Mozilla/5.0 (iPhone; CPU iPhone OS ${os} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${version} Mobile/15E148 Safari/604.1`;
const IPHONE = safari('18_1', '18.1');
const IPHONE_16 = safari('16_6', '16.6');
const IPHONE_26 = safari('18_6', '26.0');
const IPHONE_27 = safari('18_7', '27.0');
/** Una app que abre la página por dentro y no dice su versión de Safari. */
const IPHONE_SIN_VERSION = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
const CHROME_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1';
const FIREFOX_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/130.0 Mobile/15E148 Safari/605.1.15';
/** Edge también escribe «Version/», pero no es la de Safari. */
const EDGE_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 EdgiOS/130.0.2849.80 Mobile/15E148 Safari/604.1';
const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.10.100';
/** Otras apps y navegadores de iPhone, tal cual o con el «Version/» que algunos copian de Safari: no son Safari. */
const OTRAS_DE_IPHONE = [
  'GSA/345.0.696519374',
  'musical_ly_37.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store',
  'trill_370100 JsSdk/2.0',
  'BytedanceWebview/d8a21c6',
  'Barcelona 350.0.0.29.102 (iPhone16,2; iOS 18_1; es_MX)',
  '[LinkedInApp]/9.30.1',
  'Snapchat/13.10.0.46 (like Safari/8618.2.12, panda)',
  '[Pinterest/iOS]',
  'DuckDuckGo/7 Safari/605.1.15',
  'Ddg/18.1',
  'OPT/5.1.1',
  'OPiOS/16.0.15.124050',
  'OPX/3.2.1',
  'Brave',
  'Brave/1',
  'CriOS/130.0',
  'FxiOS/130.0',
  'Instagram 350.0.0.10.100',
  '[FBAN/MessengerForiOS;FBDV/iPhone16,2;]',
  '[FBIOS;FBDV/iPhone16,2;]',
].flatMap((app) => [`${IPHONE_SIN_VERSION} ${app}`, `${IPHONE_27} ${app}`]);
const DUCKDUCKGO_ANDROID = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0 Mobile DuckDuckGo/5 Safari/537.36';
const FACEBOOK_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/AP1A) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/480.0.0.0.0;]';
const TABLETA_ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const IPAD_VIEJO = 'Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1.2 Mobile/15E148 Safari/604.1';
const CHROME_IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const FACEBOOK_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/480.0.0.0;]';

describe('en qué aparato se instala', () => {
  it('iPhone y Android, si no está instalada', () => {
    expect(installDevice(IPHONE, false)).toBe('ios18');
    expect(installDevice(ANDROID, false)).toBe('android');
  });

  it('en iPhone manda la versión de Safari, no el «iPhone OS 18_x»', () => {
    expect(installDevice(IPHONE_16, false)).toBe('ios18');
    expect(installDevice(IPHONE_26, false)).toBe('ios26');
    expect(installDevice(safari('18_7', '26.4.1'), false)).toBe('ios26');
    expect(installDevice(IPHONE_27, false)).toBe('ios27');
    expect(installDevice(safari('18_7', '28.0'), false)).toBe('ios27');
  });

  it('sin versión no es Safari: no se ofrece', () => {
    expect(installDevice(IPHONE_SIN_VERSION, false)).toBeNull();
  });

  it('con una versión que Safari no tuvo (19 a 25), no se adivina: los pasos generales', () => {
    for (const v of ['19.0', '22.1', '25.9']) expect(installDevice(safari('18_7', v), false)).toBe('ios');
  });

  it('una tableta Android sí', () => {
    expect(installDevice(TABLETA_ANDROID, false)).toBe('android');
  });

  it('donde los pasos no sirven, no se ofrece: Chrome, Firefox y Edge de iPhone, Instagram y Facebook', () => {
    for (const ua of [CHROME_IPHONE, FIREFOX_IPHONE, EDGE_IPHONE, INSTAGRAM, FACEBOOK_IPHONE, FACEBOOK_ANDROID]) expect(installDevice(ua, false)).toBeNull();
  });

  it('en las demás apps y navegadores de iPhone tampoco, aunque digan «Version/»', () => {
    for (const ua of OTRAS_DE_IPHONE) expect(installDevice(ua, false), ua).toBeNull();
  });

  it('en Android esos navegadores siguen igual: sus pasos son los del menú', () => {
    expect(installDevice(DUCKDUCKGO_ANDROID, false)).toBe('android');
  });

  it('la hoja de Reserva hecha no sale en iPad: no está dibujada', () => {
    for (const ua of [IPAD, IPAD_VIEJO]) expect(installDevice(ua, false)).toBeNull();
  });

  it('ya instalada o en computadora, no se ofrece', () => {
    expect(installDevice(IPHONE, true)).toBeNull();
    expect(installDevice(MAC, false)).toBeNull();
  });
});

describe('los pasos de iPhone y iPad (crítica 1, DIBUJO-l §5)', () => {
  const renglones = (d: IphoneDevice) => PASOS_IPHONE[d].map((p) => `${p.que.map((x) => (typeof x === 'string' ? x : x.b)).join('')} · ${p.donde}`);
  const DESDE_COMPARTIR = ['Elige Compartir · Si ya lo tocaste, sigue al 3', 'Toca Ver más · El último círculo, abajo', 'Toca Agregar a Inicio · Baja un poco en la lista', 'Toca Agregar · '];

  it('iOS 27: cinco toques; el primero enseña las tres líneas o Compartir (los dos íconos, aprobado)', () => {
    expect(renglones('ios27')).toEqual(['Toca las tres líneas o Compartir · El que veas en la barra', ...DESDE_COMPARTIR]);
    expect(PASOS_IPHONE.ios27[0].pedazo).toEqual({ tipo: 'circulos', iconos: ['lineas', 'compartir'] });
    expect(installLead('ios27')).toBe('En iPhone · 5 toques');
  });

  it('iOS 26: los mismos, con los tres puntos', () => {
    expect(renglones('ios26')).toEqual(['Toca los tres puntos o Compartir · El que veas en la barra', ...DESDE_COMPARTIR]);
    expect(PASOS_IPHONE.ios26[0].pedazo).toEqual({ tipo: 'circulos', iconos: ['puntos', 'compartir'] });
    expect(installLead('ios26')).toBe('En iPhone · 5 toques');
  });

  it('iOS 18 o anterior: tres toques, sin «Ver más»', () => {
    expect(renglones('ios18')).toEqual(['Toca Compartir · Abajo, al centro', 'Toca Agregar a Inicio · Baja un poco en la lista', 'Toca Agregar · Arriba, a la derecha']);
    expect(installLead('ios18')).toBe('En iPhone · 3 toques');
  });

  it('sin versión conocida: busca Compartir, y «Ver más» si te sale', () => {
    expect(renglones('ios')).toEqual([
      'Busca Compartir · En la barra, en las tres líneas o en los tres puntos',
      'Toca Ver más · Si te sale',
      'Toca Agregar a Inicio · Baja un poco en la lista',
      'Toca Agregar · ',
    ]);
    expect(installLead('ios')).toBe('En iPhone · 4 toques');
  });

  it('iPad: Compartir arriba a la derecha', () => {
    expect(renglones('ipad')).toEqual(['Toca Compartir · Arriba, a la derecha', 'Toca Ver más · Si te sale', 'Toca Agregar a Inicio · Baja un poco en la lista', 'Toca Agregar · ']);
    expect(installLead('ipad')).toBe('En iPad · 4 toques');
  });

  it('cada paso trae su pedazo de pantalla; ninguno pide encender «Abrir como app web»', () => {
    for (const d of Object.keys(PASOS_IPHONE) as IphoneDevice[]) for (const p of PASOS_IPHONE[d]) expect(p.pedazo.tipo).toMatch(/^(circulos|menu|ver-mas|agregar)$/);
    expect(JSON.stringify(PASOS_IPHONE)).not.toMatch(/Abrir como app web|menú de la página|•••/);
  });

  it('si no le aparece, con el nombre que usa Apple; el de antes ya no sale', () => {
    expect(NO_APARECE).toEqual({
      pregunta: '¿No te aparece «Agregar a Inicio»?',
      titulo: 'Está al final de la lista',
      texto: 'Baja hasta el final y toca «Editar acciones». Ahí agrégala: desde entonces te aparece en la lista.',
    });
    expect(JSON.stringify([PASOS_IPHONE, ANDROID_STEPS, NO_APARECE])).not.toMatch(/pantalla de inicio/);
  });

  it('Android: tres toques, como estaban', () => {
    expect(ANDROID_STEPS.map((p) => `${p.verbo} ${p.que} · ${p.donde}`)).toEqual([
      'Toca los tres puntos · Arriba, a la derecha',
      'Elige Agregar a pantalla principal · En algunos teléfonos dice «Instalar app»',
      'Toca Instalar · Queda junto a tus otras apps',
    ]);
    expect(installLead('android')).toBe('En Android · 3 toques');
  });
});

describe('qué enseña /instalar', () => {
  it('cada aparato, su caso', () => {
    expect(instalarCaso(IPHONE, false)).toBe('ios18');
    expect(instalarCaso(IPHONE_26, false)).toBe('ios26');
    expect(instalarCaso(IPHONE_27, false)).toBe('ios27');
    expect(instalarCaso(safari('18_7', '22.1'), false)).toBe('ios');
    expect(instalarCaso(ANDROID, false)).toBe('android');
    expect(instalarCaso(TABLETA_ANDROID, false)).toBe('android');
    expect(instalarCaso(MAC, false)).toBe('computadora');
  });

  it('dentro de otra app en iPhone, primero Safari: Instagram, Facebook, Chrome, Firefox y Edge de iPhone', () => {
    for (const ua of [INSTAGRAM, FACEBOOK_IPHONE, CHROME_IPHONE, FIREFOX_IPHONE, EDGE_IPHONE]) expect(instalarCaso(ua, false)).toBe('otra-app');
  });

  it('y en las demás apps y navegadores de iPhone, o si no se lee la versión de Safari', () => {
    for (const ua of [IPHONE_SIN_VERSION, ...OTRAS_DE_IPHONE]) expect(instalarCaso(ua, false), ua).toBe('otra-app');
  });

  it('en Android, DuckDuckGo también enseña los pasos de Android', () => {
    expect(instalarCaso(DUCKDUCKGO_ANDROID, false)).toBe('android');
  });

  it('Facebook en Android: los pasos de Android (el dibujo solo tiene el caso de iPhone)', () => {
    expect(instalarCaso(FACEBOOK_ANDROID, false)).toBe('android');
  });

  it('el iPad: con el toque (navegador), sus pasos; sin saberlo (servidor), el QR; dentro de otra app, primero Safari', () => {
    expect(esIPad(IPAD, 5)).toBe(true);
    expect(esIPad(IPAD, 0)).toBe(false);
    expect(esIPad(MAC, 0)).toBe(false);
    expect(esIPad(IPAD_VIEJO, 0)).toBe(true);
    expect(esIPad(IPHONE, 5)).toBe(false);
    expect(instalarCaso(IPAD, false, 5)).toBe('ipad');
    expect(instalarCaso(IPAD, false)).toBe('computadora');
    expect(instalarCaso(IPAD_VIEJO, false)).toBe('ipad');
    expect(instalarCaso(CHROME_IPAD, false, 5)).toBe('otra-app');
    expect(instalarCaso(IPAD, true, 5)).toBe('ya');
    expect(instalarCaso(MAC, false, 0)).toBe('computadora');
  });

  it('ya instalada, en cualquier aparato', () => {
    for (const ua of [IPHONE, IPHONE_27, ANDROID, MAC]) expect(instalarCaso(ua, true)).toBe('ya');
  });
});

describe('el guion que atrapa el ofrecimiento de instalar', () => {
  class EventoFalso {
    type: string;
    constructor(type: string) {
      this.type = type;
    }
  }

  it('lo guarda sin quitar la barra del navegador y avisa; al instalar, lo suelta y marca que ya está', () => {
    const oyentes: Record<string, (e: unknown) => void> = {};
    const w: Record<string, unknown> = {
      addEventListener: (t: string, f: (e: unknown) => void) => {
        oyentes[t] = f;
      },
      dispatchEvent: vi.fn(),
    };
    new Function('window', 'Event', CAPTURA_INSTALAR)(w, EventoFalso);

    const ofrecimiento = { preventDefault: vi.fn() };
    oyentes.beforeinstallprompt(ofrecimiento);
    // La barrita propia de Chrome se queda (decidido por el usuario el 2026-12-04).
    expect(ofrecimiento.preventDefault).not.toHaveBeenCalled();
    expect(w.__lumaInstalar).toBe(ofrecimiento);
    expect(w.dispatchEvent).toHaveBeenLastCalledWith(expect.objectContaining({ type: EVENTO_INSTALABLE }));

    oyentes.appinstalled({});
    expect(w.__lumaInstalar).toBeUndefined();
    expect(w.__lumaInstalada).toBe(true);
    expect(w.dispatchEvent).toHaveBeenCalledTimes(2);
  });
});
