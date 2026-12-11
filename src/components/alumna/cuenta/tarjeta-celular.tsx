import { ET } from '@/components/alumna/et';
import { alumnaHost, alumnaOrigin } from '@/lib/alumna/host';
import { qrSvg } from '@/lib/alumna/qr';
import { cn } from '@/lib/utils';

const NOMBRE_QR = 'Código QR para abrir LÜMA en tu celular';

/**
 * «LÜMA en tu celular»: solo de computadora; quien la pone la esconde en celular (Tu cuenta).
 * Un QR que abre la página para poner LÜMA en el inicio del celular (`/instalar`, que llega en otro paquete)
 * y, escrita, la misma dirección para quien no pueda escanear. El QR se dibuja aquí en el servidor: no lleva JavaScript.
 */
export function TarjetaCelular({ className }: { className?: string }) {
  const svg = qrSvg(`${alumnaOrigin()}/instalar`, NOMBRE_QR);
  return (
    <section aria-label="LÜMA en tu celular" className={cn('flex items-center gap-3.5 rounded-[24px] bg-(--a-card) p-4 shadow-(--a-card-shadow)', className)}>
      {/* 72 px, como `.qr-c` de a-cta-1280 (3e): así la dirección cabe en un renglón. */}
      <div className="size-[72px] shrink-0 text-ink [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="flex min-w-0 flex-col gap-0.5">
        <b className="font-medium">LÜMA en tu celular</b>
        <p className="text-sm text-(--a-txt2)">Apunta la cámara y ábrela ahí. Te decimos cómo ponerla en tu inicio.</p>
        <p className={cn(ET, 'mt-0.5 tracking-normal normal-case [overflow-wrap:anywhere]')}>
          {alumnaHost()}/instalar
        </p>
      </div>
    </section>
  );
}
