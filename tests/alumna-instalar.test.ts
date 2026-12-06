import { describe, expect, it, vi } from 'vitest';
import { CAPTURA_INSTALAR, EVENTO_INSTALABLE, INSTALL_STEPS, NO_APARECE, installDevice, installLead, instalarCaso } from '@/lib/alumna/instalar';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
const CHROME_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1';
const FIREFOX_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/130.0 Mobile/15E148 Safari/605.1.15';
const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.10.100';
const FACEBOOK_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/AP1A) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/480.0.0.0.0;]';
const TABLETA_ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const FACEBOOK_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/480.0.0.0;]';

describe('en qué aparato se instala', () => {
  it('iPhone y Android, si no está instalada', () => {
    expect(installDevice(IPHONE, false)).toBe('iphone');
    expect(installDevice(ANDROID, false)).toBe('android');
  });

  it('una tableta Android sí', () => {
    expect(installDevice(TABLETA_ANDROID, false)).toBe('android');
  });

  it('donde los pasos no sirven, no se ofrece: Chrome y Firefox de iPhone, Instagram y Facebook', () => {
    for (const ua of [CHROME_IPHONE, FIREFOX_IPHONE, INSTAGRAM, FACEBOOK_ANDROID]) expect(installDevice(ua, false)).toBeNull();
  });

  it('un iPad nuevo se anuncia como Mac: no se distingue, no se ofrece', () => {
    expect(installDevice(IPAD, false)).toBeNull();
  });

  it('ya instalada o en computadora, no se ofrece', () => {
    expect(installDevice(IPHONE, true)).toBeNull();
    expect(installDevice(MAC, false)).toBeNull();
  });
});

describe('los pasos, con los textos de iOS 26 (I7)', () => {
  const renglones = (device: 'iphone' | 'android') => INSTALL_STEPS[device].map((p) => `${p.verbo} ${p.que} · ${p.donde}`);

  it('iPhone: cuatro toques, «Agregar a pantalla de inicio» y «Abrir como app web» al final', () => {
    expect(renglones('iphone')).toEqual([
      'Toca ••• · Abajo, junto a la dirección',
      'Elige Compartir · Se abre una lista',
      'Toca Agregar a pantalla de inicio · Baja un poco en la lista',
      'Toca Agregar · Deja encendido «Abrir como app web»',
    ]);
    expect(installLead('iphone')).toBe('En iPhone · 4 toques');
  });

  it('si no le aparece, con el nombre de iOS 26; el de antes ya no sale', () => {
    expect(NO_APARECE).toEqual({
      pregunta: '¿No te aparece «Agregar a pantalla de inicio»?',
      titulo: 'Está al final de la lista',
      texto: 'Baja hasta el final y toca «Editar acciones». Ahí activa «Agregar a pantalla de inicio»: desde entonces te aparece en la lista.',
    });
    expect(JSON.stringify([INSTALL_STEPS, NO_APARECE])).not.toMatch(/Agregar a inicio/);
  });

  it('Android: tres toques, como estaban', () => {
    expect(renglones('android')).toEqual([
      'Toca los tres puntos · Arriba, a la derecha',
      'Elige Agregar a pantalla principal · En algunos teléfonos dice «Instalar app»',
      'Toca Instalar · Queda junto a tus otras apps',
    ]);
    expect(installLead('android')).toBe('En Android · 3 toques');
  });
});

describe('qué enseña /instalar', () => {
  it('cada aparato, su caso', () => {
    expect(instalarCaso(IPHONE, false)).toBe('iphone');
    expect(instalarCaso(ANDROID, false)).toBe('android');
    expect(instalarCaso(TABLETA_ANDROID, false)).toBe('android');
    expect(instalarCaso(MAC, false)).toBe('computadora');
  });

  it('dentro de otra app en iPhone, primero Safari: Instagram, Facebook, Chrome y Firefox de iPhone', () => {
    for (const ua of [INSTAGRAM, FACEBOOK_IPHONE, CHROME_IPHONE, FIREFOX_IPHONE]) expect(instalarCaso(ua, false)).toBe('otra-app');
  });

  it('Facebook en Android: los pasos de Android (el dibujo solo tiene el caso de iPhone)', () => {
    expect(instalarCaso(FACEBOOK_ANDROID, false)).toBe('android');
  });

  it('un iPad nuevo se anuncia como Mac: le sale el QR', () => {
    expect(instalarCaso(IPAD, false)).toBe('computadora');
  });

  it('ya instalada, en cualquier aparato', () => {
    for (const ua of [IPHONE, ANDROID, MAC]) expect(instalarCaso(ua, true)).toBe('ya');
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
