import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { setting } from '@/db/schema';

/*
 * El ícono de la app de las alumnas (Ajustes › Ícono, dibujo del bloque 3, p13 y p14; plan de la 2b, rama 2,
 * decisión 7; D-59 del 2026-12-09): una de cinco, la de inicio la Ü en carbón sobre marfil, como el logo del sitio.
 * Los archivos los hace scripts/hacer-iconos.ts y viven en public/reservas/. Cada opción tiene direcciones propias:
 * Chrome trata la dirección de un ícono como inmutable.
 */

export const ICONOS_APP = ['marfil-carbon', 'marfil', 'tierra', 'carbon', 'ele'] as const;
export type IconoApp = (typeof ICONOS_APP)[number];
export const ICONO_APP_KEY = 'iconoApp';
export const ICONO_DE_INICIO: IconoApp = 'marfil-carbon';
export const NOMBRE_ICONO: Readonly<Record<IconoApp, string>> = {
  'marfil-carbon': 'la Ü en carbón sobre marfil',
  marfil: 'la Ü en tierra sobre marfil',
  tierra: 'la Ü sobre tierra',
  carbon: 'la Ü sobre carbón',
  ele: 'la L del logo',
};
/** Opciones que existieron y salieron (arena, D-59). Si quedó guardada, va la de inicio sin anotarse como error. */
const ICONOS_QUE_SALIERON: readonly unknown[] = ['arena'];

export const esIconoApp = (v: unknown): v is IconoApp => typeof v === 'string' && (ICONOS_APP as readonly string[]).includes(v);

/**
 * Las direcciones de los archivos de una opción. Los PNG de tierra, las de siempre, sin el nombre al final (fue la de
 * inicio hasta el 2026-12-09). La pestaña (la Ü gruesa, o la L engrosada, que se leen en 16 px) en SVG y en ICO.
 */
export function archivosIcono(icono: IconoApp) {
  const fin = icono === 'tierra' ? '' : `-${icono}`;
  return {
    i192: `/reservas/icono-192${fin}.png`,
    i512: `/reservas/icono-512${fin}.png`,
    maskable: `/reservas/icono-maskable-512${fin}.png`,
    apple: `/reservas/icono-apple${fin}.png`,
    pestana: `/reservas/pestana-${icono}.svg`,
    favicon: `/reservas/pestana-${icono}.ico`,
  };
}

/** El elegido. Sin fila, la de inicio; lo guardado que no es una de las cinco, la de inicio (y se anota, salvo arena). */
export async function leerIconoApp(db: DbOrTx): Promise<IconoApp> {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, ICONO_APP_KEY));
  if (!row) return ICONO_DE_INICIO;
  if (esIconoApp(row.value)) return row.value;
  if (!ICONOS_QUE_SALIERON.includes(row.value)) console.error('[ícono] lo guardado no es una de las cinco opciones; va el de inicio');
  return ICONO_DE_INICIO;
}

/** Para el service worker y los íconos de la pestaña y del iPhone: si la base no responde, la de inicio, no un error.
 * El manifiesto no: con la base caída da 503 (respuestaManifiesto, en src/lib/alumna/manifiesto.ts). */
export async function iconoParaServir(db: DbOrTx): Promise<IconoApp> {
  try {
    return await leerIconoApp(db);
  } catch (err) {
    console.error('[ícono] no se pudo leer el elegido; va el de inicio', err);
    return ICONO_DE_INICIO;
  }
}
