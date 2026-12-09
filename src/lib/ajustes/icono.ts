import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { setting } from '@/db/schema';

/*
 * El ícono de la app de las alumnas (Ajustes › Ícono, dibujo del bloque 3, p13 y p14; plan de la 2b, rama 2,
 * decisión 7): la Ü sobre una de cuatro. Los PNG los hace scripts/hacer-iconos.ts y viven en public/reservas/. Cada
 * opción tiene direcciones propias: Chrome trata la dirección de un ícono como inmutable.
 */

export const ICONOS_APP = ['tierra', 'marfil', 'arena', 'carbon'] as const;
export type IconoApp = (typeof ICONOS_APP)[number];
export const ICONO_APP_KEY = 'iconoApp';
export const ICONO_DE_INICIO: IconoApp = 'tierra';
export const NOMBRE_ICONO: Readonly<Record<IconoApp, string>> = {
  tierra: 'la Ü sobre tierra',
  marfil: 'la Ü sobre marfil',
  arena: 'la Ü sobre arena',
  carbon: 'la Ü sobre carbón',
};

export const esIconoApp = (v: unknown): v is IconoApp => typeof v === 'string' && (ICONOS_APP as readonly string[]).includes(v);

/** Las direcciones de los PNG de una opción. Tierra, las de siempre (quien ya instaló la app las tiene guardadas). */
export function archivosIcono(icono: IconoApp) {
  const fin = icono === 'tierra' ? '' : `-${icono}`;
  return {
    i192: `/reservas/icono-192${fin}.png`,
    i512: `/reservas/icono-512${fin}.png`,
    maskable: `/reservas/icono-maskable-512${fin}.png`,
    apple: `/reservas/icono-apple${fin}.png`,
  };
}

/** El elegido. Sin fila, tierra; lo guardado que no es una de las cuatro, tierra (y se anota). */
export async function leerIconoApp(db: DbOrTx): Promise<IconoApp> {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, ICONO_APP_KEY));
  if (!row) return ICONO_DE_INICIO;
  if (esIconoApp(row.value)) return row.value;
  console.error('[ícono] lo guardado no es una de las cuatro opciones; va el de tierra');
  return ICONO_DE_INICIO;
}

/** Para el service worker y el ícono del iPhone: si la base no responde, el de tierra, no un error. El manifiesto no:
 * con la base caída da 503 (respuestaManifiesto, en src/lib/alumna/manifiesto.ts). */
export async function iconoParaServir(db: DbOrTx): Promise<IconoApp> {
  try {
    return await leerIconoApp(db);
  } catch (err) {
    console.error('[ícono] no se pudo leer el elegido; va el de tierra', err);
    return ICONO_DE_INICIO;
  }
}
