'use client';

import { Check } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type CSSProperties } from 'react';
import { markNoClassesNoticeAction } from '@/app/alumna/_acciones/horario';
import { aButton } from '@/components/alumna/button';
import { horarioHref, useHorarioParam } from '@/components/alumna/horario/params';
import { AModal, AModalDescription, AModalTitle } from '@/components/alumna/modal';
import { ATextLink, aQuieto } from '@/components/alumna/text-link';
import { useDesktop } from '@/components/alumna/use-desktop';
import { cn } from '@/lib/utils';

/** El aro del saldo en cero (`.aro` de linea.css). */
function Aro({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn('relative grid size-[92px] place-items-center', className)}>
      <svg viewBox="0 0 92 92" className="absolute inset-0 -rotate-90">
        <circle cx="46" cy="46" r="40" fill="none" strokeWidth="7" className="stroke-ink/10" />
      </svg>
      <b className="font-heading text-4xl leading-none font-normal">0</b>
    </span>
  );
}

/** Las palomitas de su último paquete, que se llenan una por una (`.sc-tiras.fx-llena`). */
function Palomitas({ total, tomadas, className }: { total: number; tomadas: number; className?: string }) {
  return (
    <div className={cn('flex-col items-center gap-2.5', className)}>
      <div aria-hidden className="grid gap-1.5 [grid-template-columns:repeat(var(--n),28px)]" style={{ '--n': Math.min(total, 8) } as CSSProperties}>
        {Array.from({ length: total }, (_, i) => (
          <i key={i} className={cn('grid size-7 place-items-center rounded-full not-italic', i < tomadas ? 'a-llena bg-(--a-sand)' : 'shadow-[inset_0_0_0_1.5px_rgb(44_44_44/0.3)]')} style={{ '--i': i } as CSSProperties}>
            {i < tomadas ? <Check className="size-3.5" strokeWidth={2.4} /> : null}
          </i>
        ))}
      </div>
      <span className="text-sm text-(--a-txt2)">
        {tomadas} de {total} clases tomadas
      </span>
    </div>
  );
}

type Props = {
  /** El texto de celular («Tu paquete de 8 clases se terminó. Cuando quieras…»). */
  lead: string;
  /** Las palomitas de computadora, o null para el aro. */
  palomitas: { total: number; tomadas: number } | null;
  /** Computadora: «Venció el 28 de noviembre. Elige el siguiente…» si el paquete venció con clases sin usar (entonces no hay palomitas), o null. */
  vencio: string | null;
  /** El día de la clase: «Ahora no» regresa al horario en ese día, con el filtro de coach que tenía. */
  dia: string;
};

/** «Sin clases: el aviso» (96FYU… y renglón 15), una vez cada vez que se le acaban. Al enseñarse, se anota que ya salió. */
export function SinClasesAviso({ lead, palomitas, vencio, dia }: Props) {
  const router = useRouter();
  const [coach] = useHorarioParam('coach');
  const desktop = useDesktop();
  const [open, setOpen] = useState(true);
  useEffect(() => {
    void markNoClassesNoticeAction().catch(() => undefined);
    // La pestaña dice lo que se ve, no «Elige tu lugar».
    // Con la misma plantilla de src/app/alumna/layout.tsx ('%s · LÜMA Pilates').
    document.title = 'Sin clases · LÜMA Pilates';
  }, []);
  const ahoraNo = () => {
    setOpen(false);
    // replace, no push: «Atrás» no debe volver a enseñar el aviso.
    router.replace(horarioHref(dia, coach));
  };
  return (
    <AModal open={open} onClose={ahoraNo} className="lg:w-[440px]">
      <div className="flex flex-col items-center gap-4 px-5 pt-7 pb-4 text-center text-[15px] lg:px-9 lg:pt-9 lg:pb-6 lg:text-[17px]">
        {/* Con «venció» (`fin2c`, «suave») en computadora no hay palomitas ni cuenta: nada arriba del título. */}
        <Aro className={palomitas || vencio ? 'lg:hidden' : undefined} />
        {palomitas ? <Palomitas {...palomitas} className="hidden lg:flex" /> : null}
        <div className="flex flex-col gap-2">
          <AModalTitle className="font-heading text-[24px] leading-[1.1] tracking-normal lg:text-[28px]">
            <span className="lg:hidden">Uy, se acabaron tus clases.</span>
            <span className="hidden lg:inline">{vencio ? 'Tu paquete venció.' : '¿Lista para otra ronda?'}</span>
          </AModalTitle>
          {/* En computadora no hay texto, salvo el de «venció»; el de celular no se ve ahí, así que tampoco se lee. */}
          {desktop === false ? <AModalDescription className="text-(--a-txt2)">{lead}</AModalDescription> : desktop === true && vencio ? <AModalDescription className="text-(--a-txt2)">{vencio}</AModalDescription> : null}
        </div>
        {/* El 3 pone aquí «Tu último paquete» con «Comprar otro igual» (96FYU…; renglón 15 de computadora, en tarjeta blanca). */}
        <div className="flex w-full flex-col items-center gap-2">
          <Link href="/paquetes" className={aButton({ block: true })}>
            Ver paquetes
          </Link>
          <ATextLink onClick={ahoraNo} className={cn(aQuieto, 'min-h-[49px] text-sm')}>Ahora no</ATextLink>
        </div>
      </div>
    </AModal>
  );
}
