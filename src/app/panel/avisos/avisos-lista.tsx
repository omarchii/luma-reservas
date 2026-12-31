'use client';

import { Bell, CalendarDays, CirclePause, Globe, Lock, Mail, User, type LucideIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { openNotificationAction } from '@/app/panel/avisos/actions';
import { irAlAviso } from '@/app/panel/avisos/ir-al-aviso';
import { Avatar } from '@/components/kit/avatar';
import { pedirSalir } from '@/components/kit/guardar';
import { RENGLONES } from '@/components/kit/renglon-dato';
import type { AvisoFila, TipoDeAviso } from '@/lib/panel/avisos-fila';
import { cn } from '@/lib/utils';

/** El ícono de cada aviso (dibujo `AV5`, p5-linea.js:247-249); con quien lo originó, va su foto o su inicial. */
const ICONO: Record<TipoDeAviso, LucideIcon> = { persona: User, clase: CalendarDays, pausa: CirclePause, pagina: Globe, permiso: Lock, correo: Mail, otro: Bell };

function Icono({ tipo }: { tipo: TipoDeAviso }) {
  const I = ICONO[tipo];
  return <I className="size-5" />;
}

/**
 * Los avisos en una sola lista, sin títulos de día (bloque 5, `avisos`; lista junta, duda 17): cada uno es un botón que
 * lo abre (lo marca leído y lleva a lo que avisa; en «Ver como» solo lleva) y dice cuándo llegó («Hace 20 min», «Ayer»,
 * «Lun 7 dic»). Sin leer: la letra a 600, «Sin leer:» para el lector y el punto tierra. `alAbrir`: el desplegable de
 * 5.19 se cierra al tocar un aviso, también si lleva a la misma pantalla (ahí no cambia la ruta).
 *
 * El renglón es `.d-pe` (libre-d.css:95-99: 64 de alto, `10 0`, gap 14, 16/500 y 14 en `--t2`, los dos a 1.35, línea entre dos), no
 * `.b3-r`: por eso no es `RenglonDato` (gap 12 y sin el 600). Al pasar el ratón se pinta como `RenglonLiga` (D-46,
 * p5-v2.css:28-29) y al apretar se hunde a .99 (p5-v2.css:278).
 */
export function AvisosLista({ avisos, alAbrir, volverA }: { avisos: AvisoFila[]; alAbrir?: () => void; volverA?: () => HTMLElement | null }) {
  const router = useRouter();
  // La acción marca y dice a dónde; aquí se navega: si ya se está ahí, no (no se vuelve a montar la pantalla), y si
  // es a otro lado, con «¿Salir sin guardar?» cuando hay algo escrito. `volverA`: a dónde va el foco si cancelan (en el
  // desplegable, la campana: el aviso tocado ya no existe), como el buscador.
  const abrir = async (id: string) =>
    irAlAviso(await openNotificationAction(id), window.location.href, { pedirSalir: (salir) => pedirSalir(salir, volverA?.()), ir: (to) => router.push(to) });
  return (
    <ul className={RENGLONES}>
      {avisos.map((a) => (
        <li key={a.id}>
          {/* React manda la acción en el `submit`; cerrar el desplegable ahí no la detiene. */}
          <form action={() => abrir(a.id)} onSubmit={alAbrir}>
            <button
              type="submit"
              className="group relative flex min-h-16 w-full items-center gap-3.5 rounded-[var(--r-m)] py-2.5 text-left text-ink outline-none focus-visible:ring-2 focus-visible:ring-em motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-ui motion-safe:active:scale-[.99]"
            >
              {/* rounded-[1rem], no rounded-2xl: en este proyecto rounded-2xl mide 28 (globals.css:79). */}
              <span aria-hidden className="absolute -inset-x-3 inset-y-[3px] rounded-[1rem] bg-background opacity-0 group-hover:opacity-100 motion-safe:transition-opacity motion-safe:duration-250 motion-safe:ease-ui" />
              {a.quien ? (
                <Avatar name={a.quien.nombre} src={a.quien.foto} className="relative size-10 flex-none" />
              ) : (
                <span aria-hidden className="relative grid size-10 flex-none place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)]">
                  <Icono tipo={a.tipo} />
                </span>
              )}
              <span className="relative flex min-w-0 flex-1 flex-col leading-[1.35] [overflow-wrap:anywhere]">
                <span className={cn('text-base/[1.35]', a.sinLeer ? 'font-semibold' : 'font-medium', a.tipo === 'correo' && '[text-wrap:balance]')}>
                  {a.sinLeer && <span className="sr-only">Sin leer: </span>}
                  {a.mensaje}
                </span>
                <span className="text-sm/[1.35] text-muted-ink">{a.cuando}</span>
              </span>
              {a.sinLeer && <span aria-hidden className="relative size-[0.5625rem] flex-none rounded-full bg-em" />}
            </button>
          </form>
        </li>
      ))}
    </ul>
  );
}
