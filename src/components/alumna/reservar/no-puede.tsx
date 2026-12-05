import { Calendar, Check, Clock, Users, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { IconoCirculo } from '@/components/alumna/espera/piezas';
import type { Clase, Razon } from '@/lib/alumna/clase';
import { laOLas, weekdayDateLabel } from '@/lib/alumna/fechas';
import { timeLabel } from '@/lib/booking/time';

type Texto = { icono: LucideIcon; titulo: string; lead: string[]; boton: string; mia?: boolean };

const alas = (time: string) => `a ${laOLas(time)} ${timeLabel(time)}`;

/** Los textos de cada caso (`NP` de mas-2c.js). `lead` va una frase por renglón. */
export function noPuedeTexto(c: Pick<Clase, 'razon' | 'time' | 'mine' | 'abreEl'>): Texto {
  switch (c.razon as Razon) {
    case 'empezo':
      return { icono: Clock, titulo: 'Esta clase ya empezó.', lead: [`Empezó ${alas(c.time)}.`, 'Elige otra hora.'], boton: 'Ver el horario' };
    case 'cerro':
      return { icono: Clock, titulo: 'Ya no se puede reservar.', lead: ['Las reservas de esta clase ya cerraron.', 'Elige otra hora.'], boton: 'Ver el horario' };
    case 'mia':
      return { icono: Check, titulo: 'Ya tienes lugar en esta clase.', lead: [`Tu reformer es el ${c.mine}.`, 'Te esperamos.'], boton: 'Ver mi reserva', mia: true };
    case 'abre':
      return { icono: Calendar, titulo: 'Todavía no se puede reservar.', lead: [`Esta clase se abre el ${weekdayDateLabel(c.abreEl!)}.`, 'Vuelve ese día.'], boton: 'Ver el horario' };
    case 'llena':
      // Lectura 28. Desde la tarea 10 del 2e-espera la clase llena abre su lista de espera; aquí solo cae todavía la que
      // tiene su lugar apartado (`ofrecida`), hasta que la tarea 11 pinte «Se liberó tu lugar».
      return { icono: Users, titulo: 'Esta clase está llena.', lead: ['Elige otra hora.'], boton: 'Ver el horario' };
    default:
      return { icono: Calendar, titulo: 'Esa clase ya no está en el horario.', lead: ['El estudio la quitó o la cambió de hora.', 'Mira cómo quedó.'], boton: 'Ver el horario' };
  }
}

/** El ícono en círculo (`.np-i`), la misma pieza de la lista de espera; con «Ya tienes lugar», en carbón. */
export function NoPuedeIcono({ t }: { t: Texto }) {
  return <IconoCirculo icon={t.icono} oscuro={t.mia} />;
}

/** Cada frase en su renglón; el espacio antes de un número no parte el renglón (NBSP escapado). */
export function NoPuedeLead({ t }: { t: Texto }) {
  return (
    <>
      {t.lead.map((l) => (
        <span key={l} className="block">
          {l.replace(/ (\d)/g, '\u00a0$1')}
        </span>
      ))}
    </>
  );
}

/** El único botón: a Mis clases si ya tiene lugar; si no, al horario en ese día. */
export function NoPuedeBoton({ t, horario }: { t: Texto; horario: string }) {
  return (
    <Link href={t.mia ? '/mis-clases' : horario} className={aButton({ block: true })}>
      {t.boton}
    </Link>
  );
}
