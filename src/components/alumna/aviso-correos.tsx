import type { ReactNode } from 'react';
import { AFieldError } from '@/components/alumna/field';
import { APARTE } from '@/components/alumna/se-abre';
import { aInlineLink, aTextLink } from '@/components/alumna/text-link';
import { cn } from '@/lib/utils';

/** «Escribir por WhatsApp» dentro del aviso, en carbón y sin partirse. `wa`: el chat del estudio con el mensaje escrito; sin él, nada. */
export function LigaNoLlega({ wa, className }: { wa: string | null; className?: string }) {
  if (!wa) return null;
  return (
    <a href={wa} target="_blank" rel="noreferrer" className={cn(aInlineLink, 'whitespace-nowrap', className)}>
      Escribir por WhatsApp
      {APARTE}
    </a>
  );
}

/**
 * «¿No te llega? Escríbenos por WhatsApp», en su renglón bajo las ligas del código (acceso, página 4, `q-cod-*`): sale al
 * pedir otro código y se queda. Con la forma de «¿Sin contraseña? Entra con un código» (`.gj-liga`); 4 menos de aire arriba y 6
 * menos abajo (`.gq-nollega`).
 */
export function NoTeLlega({ wa }: { wa: string | null }) {
  if (!wa) return null;
  return (
    <div className="-mt-1 -mb-1.5 flex justify-center">
      <a href={wa} target="_blank" rel="noreferrer" className={aTextLink}>
        {/* El texto escondido va dentro del `span`: `.a-lnk > span` lo volvería parte del renglón. */}
        <span>
          <i className="font-normal text-(--a-txt2) not-italic">¿No te llega?</i> Escríbenos por WhatsApp
          {APARTE}
        </span>
      </a>
    </div>
  );
}

/**
 * Un aviso con «Escribir por WhatsApp», en Entrar y en «Crea tu cuenta»: «Hoy los correos no están saliendo…» (acceso, página 3,
 * `n-ent-*` y `n-cta-*`) y el tope de códigos del día (página 4, `q-ent-*`). En celular van corridos; en tableta y
 * computadora, el texto a la izquierda, partido parejo, y la liga a la derecha, al pie, a 16 como mínimo (`mas-3e-n.css`).
 */
export function AvisoConWhatsApp({ id, wa, className, children }: { id: string; wa: string | null; className?: string; children: ReactNode }) {
  return (
    <AFieldError id={id} className={className} textClassName="min-[600px]:flex min-[600px]:flex-1 min-[600px]:items-end min-[600px]:justify-between min-[600px]:gap-4">
      <span className="min-w-0 min-[600px]:text-balance">{children}</span>{' '}
      <LigaNoLlega wa={wa} className="min-[600px]:shrink-0" />
    </AFieldError>
  );
}
