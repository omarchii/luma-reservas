import { describe, expect, it } from 'vitest';
import { installDevice } from '@/lib/alumna/instalar';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
const CHROME_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1';
const FIREFOX_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/130.0 Mobile/15E148 Safari/605.1.15';
const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.10.100';
const FACEBOOK_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/AP1A) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/480.0.0.0.0;]';
const TABLETA_ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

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
