import { ArrowRightLeft, Clock } from 'lucide-react';
import { Copo } from '@/components/alumna/copo';
import type { BookingRules } from '@/lib/booking/rules';

/** Las tres notas de Paquetes, en una tarjeta. Los números salen de las reglas, con sus casos en cero. */
export function buenoSaber(rules: Pick<BookingRules, 'llegaMinutosAntes' | 'cancelarHoras'>): [string, string][] {
  const llega = rules.llegaMinutosAntes === 0 ? 'Llega puntual' : `Llega ${rules.llegaMinutosAntes} ${rules.llegaMinutosAntes === 1 ? 'minuto' : 'minutos'} antes`;
  const cancela = rules.cancelarHoras === 0 ? 'Cancela sin costo hasta que empiece' : `Cancela sin costo hasta ${rules.cancelarHoras} ${rules.cancelarHoras === 1 ? 'hora' : 'horas'} antes`;
  return [
    ['Antes de venir', `${llega} y trae calcetas antiderrapantes y agua.`],
    ['Si no puedes ir', `${cancela} y tu clase regresa a tu paquete.`],
    ['Si viajas', 'Si viajas o te enfermas, tus días dejan de correr y tu paquete te espera.'],
  ];
}

const ICONOS = [Clock, ArrowRightLeft, Copo];

export function BuenoSaber({ rules }: { rules: Pick<BookingRules, 'llegaMinutosAntes' | 'cancelarHoras'> }) {
  return (
    <div className="rounded-[24px] bg-(--a-card) px-4 py-1 shadow-(--a-card-shadow) lg:px-[18px] lg:py-0.5">
      {buenoSaber(rules).map(([t, p], i) => {
        const Icon = ICONOS[i];
        return (
          <div key={t} className="flex items-center gap-3.5 py-3.5 not-first:border-t not-first:border-(--a-hair)">
            <span aria-hidden className="grid size-6 shrink-0 place-items-center">
              <Icon className="size-5" strokeWidth={1.6} />
            </span>
            <span className="flex flex-col gap-0.5">
              <b className="font-medium">{t}</b>
              <span className="text-sm text-(--a-txt2)">{p}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}
