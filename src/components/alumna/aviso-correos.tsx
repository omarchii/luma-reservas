import { AFieldError } from '@/components/alumna/field';
import { APARTE } from '@/components/alumna/se-abre';
import { aInlineLink } from '@/components/alumna/text-link';
import { HOY_NO_SALEN } from '@/lib/messages';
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
 * «Hoy los correos no están saliendo.» en Entrar y en «Crea tu cuenta» (acceso, página 3, `n-ent-*` y `n-cta-*`;
 * `1798119952-cc4f`): la frase, lo que sí funciona ahí y la liga. En celular van corridas; en tableta y computadora, el texto
 * a la izquierda, partido en sus dos frases, y la liga a la derecha, al pie, a 16 como mínimo (`mas-3e-n.css`).
 */
export function AvisoCorreos({ id, queSi, wa, className }: { id: string; queSi: string; wa: string | null; className?: string }) {
  return (
    <AFieldError id={id} className={className} textClassName="min-[600px]:flex min-[600px]:flex-1 min-[600px]:items-end min-[600px]:justify-between min-[600px]:gap-4">
      <span className="min-w-0 min-[600px]:text-balance">
        {HOY_NO_SALEN} {queSi}
      </span>{' '}
      <LigaNoLlega wa={wa} className="min-[600px]:shrink-0" />
    </AFieldError>
  );
}
