import { MessageCircle, Phone } from 'lucide-react';
import type { ligasDeTelefono } from '@/lib/panel/telefono';

// 40 a la vista con línea fina (p1-linea.css:157) y 44 para el dedo (el ::after crece 2 por lado).
const REDONDO =
  "relative grid size-10 place-items-center rounded-full bg-surface text-ink shadow-[inset_0_0_0_1px_var(--line)] outline-none after:absolute after:-inset-0.5 after:content-[''] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-transform motion-safe:duration-[160ms] motion-safe:ease-ui motion-safe:active:scale-[.94] lg:hover:text-em";

/** Los dos botones redondos: llamar y, si el número está completo, WhatsApp. `nombre`: el de pila, para el lector. */
export function LlamarYEscribir({ ligas, nombre }: { ligas: NonNullable<ReturnType<typeof ligasDeTelefono>>; nombre: string }) {
  return (
    <span className="inline-flex shrink-0 gap-2">
      <a href={ligas.llamar} aria-label={`Llamarle a ${nombre}`} className={REDONDO}>
        <Phone className="size-5" strokeWidth={1.8} aria-hidden />
      </a>
      {ligas.whatsapp ? (
        <a href={ligas.whatsapp} target="_blank" rel="noreferrer" aria-label={`Escribirle a ${nombre} por WhatsApp`} className={REDONDO}>
          <MessageCircle className="size-5" strokeWidth={1.8} aria-hidden />
        </a>
      ) : null}
    </span>
  );
}
