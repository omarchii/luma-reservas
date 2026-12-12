import { fichaAlumnaAction } from '@/app/panel/alumnas/actions';
import { permisosParaLeer } from '@/lib/equipo/sesion';
import { leerDireccionAlumnas } from '@/lib/panel/alumnas/direccion';
import { requirePanelSession } from '@/lib/session';
import { puertaDelMuestrario } from '../datos';
import { MuestraVender } from './muestra';

/**
 * Solo pruebas (tarea 4): la hoja de vender sobre la ficha de `?alumna=`, con su lectura y su acción de verdad, para la
 * comprobación visual mientras la ficha (tarea 7) no está en la rama. Con la ficha, la prueba de navegador y las capturas
 * abren la hoja desde «Vender paquete» de la ficha (`alumnas-vender.spec.ts`, `capturas-alumnas-vender.spec.ts`).
 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await puertaDelMuestrario();
  const sesion = await requirePanelSession();
  const sp = await searchParams;
  const direccion = leerDireccionAlumnas({ alumna: sp.alumna });
  const ficha = direccion.alumna ? await fichaAlumnaAction(direccion.alumna) : null;
  // Lo apartado, grupo G (2026-12-12), solo para mirar (no se guarda nada así): `&sinPaquetes=1`, la ficha sin paquetes a
  // la venta; `&soloCortesia=1`, quien puede dar cortesía y no vender. El servidor sigue revisando con los permisos de verdad.
  const leida = ficha?.ok
    ? {
        ...ficha.data,
        ...(sp.sinPaquetes === '1' ? { paquetesParaVender: [] } : {}),
        ...(sp.soloCortesia === '1' ? { puede: { ...ficha.data.puede, vender: false, cortesia: true } } : {}),
      }
    : null;
  return <MuestraVender direccion={direccion} permisos={[...permisosParaLeer(sesion)]} ficha={leida} error={ficha && !ficha.ok ? ficha.message : null} />;
}
