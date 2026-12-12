'use client';

import { UserRound } from 'lucide-react';
import { useState } from 'react';
import type { OpcionPuesto } from '@/app/panel/usuarios/[id]/cuenta';
import { claseDeVentanaSuPuesto, PasoSuPuesto } from '@/app/panel/usuarios/[id]/hoja-su-puesto';
import { HojaD33 } from '@/components/panel/hoja-d33';
import type { ActionResult } from '@/lib/action-result';
import { useDesktop } from '@/lib/use-desktop';

/** Las frases de los agregados son de muestra: en la app salen de `fraseDePuesto`. */
const TODOS: OpcionPuesto[] = [
  { clave: 'coach', nombre: 'Coach', frase: 'Su perfil, sus clases, pasar lista y la nota de la clase.' },
  { clave: 'recepcion', nombre: 'Recepción', frase: 'Todas las clases, reservar por una alumna y contestar pausas.' },
  { clave: 'duena', nombre: 'Gerencia', frase: 'Todo en el panel.' },
  { clave: 'p-redes', nombre: 'Redes', frase: 'Ajustes · 3 permisos' },
  { clave: 'p-coordina', nombre: 'Coordinación del estudio', frase: 'Clases, Alumnas y Ajustes · 14 permisos' },
  { clave: 'p-caja', nombre: 'Caja', frase: 'Alumnas · 4 permisos' },
  { clave: 'p-limpieza', nombre: 'Limpieza', frase: 'Clases · 1 permiso' },
  { clave: 'p-ventas', nombre: 'Ventas', frase: 'Alumnas · 5 permisos' },
];
/** Lo que contesta el servidor (`cambiarPuesto`, src/lib/permissions/puesto.ts). */
const FALLAS: Record<string, string> = {
  'ya-no-existe': 'Ese puesto ya no existe. Elige otro.',
  'no-te-lo-quites': 'No puedes quitarte este permiso. Pídeselo a otra persona que maneje las cuentas.',
  ultima: 'Tiene que quedar al menos una persona que pueda manejar las cuentas.',
};

/** «Su puesto» con los que se pidan y con lo que las cuentas de prueba no dan solas: ocho puestos, guardando y cada error. */
export function MuestraSuPuesto({ cuantos, hoy, falla }: { cuantos: number; hoy: string | null; falla: string | null }) {
  const pc = useDesktop();
  const [quitado, setQuitado] = useState<string | null>(null);
  const guardar = async (puesto: string): Promise<ActionResult<unknown>> => {
    if (falla === 'espera') return new Promise(() => {});
    if (falla === 'red') throw new Error('sin red');
    if (falla === 'ya-no-existe') setQuitado(puesto); // la lista se vuelve a leer y llega sin él
    if (falla && FALLAS[falla]) return { ok: false, message: FALLAS[falla] };
    return { ok: true, data: null };
  };
  if (pc === null) return null;
  const paso = <PasoSuPuesto persona="Dani" puestoDeHoy={hoy} puestos={TODOS.slice(0, cuantos).filter((p) => p.clave !== quitado)} pc={pc} alCerrar={() => {}} alGuardar={() => {}} guardar={guardar} />;
  if (pc) return paso;
  return (
    // Con más de cuatro, 560 en tableta, como la hoja de verdad (`cuenta-persona.tsx`).
    <HojaD33 open onOpenChange={() => {}} icono={<UserRound />} titulo="Dani" botones={null} className={claseDeVentanaSuPuesto(cuantos)}>
      {paso}
    </HojaD33>
  );
}
