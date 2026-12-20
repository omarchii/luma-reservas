import { expect, type Page } from '@playwright/test';
import { esComputadora } from './alumna-helpers';

// Lo que comparten las pruebas de /instalar y de Términos y Privacidad con sus capturas (capturas-paginas.alumna.ts).

/** Safari de iPhone: el sistema va congelado en «18_7» y la versión de verdad en «Version/NN». */
const safariDeIPhone = (version: string) => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${version} Mobile/15E148 Safari/604.1`;
export const IPHONE = safariDeIPhone('26.0');
export const IPHONE_27 = safariDeIPhone('27.0');
export const IPHONE_18 = safariDeIPhone('18.7');
/** iPad con iPadOS 13 o más: se anuncia como Mac (su pantalla se toca: `maxTouchPoints`). */
export const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
export const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 356.0.0.24.108 (iPhone16,2; iOS 26_0; es_MX)';
/** Chrome de Android (las capturas en 1280 lo piden: la computadora de las pruebas es de escritorio). */
export const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';

/** Lo que hace Chrome de Android cuando se puede instalar. Si se toca «Instalar LÜMA», deja `__instalo` en true. */
export async function ofrecerInstalar(page: Page) {
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
    e.prompt = async () => {
      (window as unknown as { __instalo: boolean }).__instalo = true;
    };
    e.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(e);
  });
}

/** En celular abre la sección (cerrada al llegar); en computadora ya se ve, no hay nada que abrir. */
export async function abrirSeccion(page: Page, titulo: string) {
  if (esComputadora(page)) return;
  const boton = page.getByRole('heading', { level: 2 }).getByRole('button', { name: titulo, exact: true });
  await expect(boton).toHaveAttribute('aria-expanded', 'false');
  await boton.click();
  await expect(boton).toHaveAttribute('aria-expanded', 'true');
}
