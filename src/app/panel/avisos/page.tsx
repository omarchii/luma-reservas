import { Bell } from 'lucide-react';
import { EmptyState } from '@/components/kit/empty-state';
import { PageHead } from '@/components/kit/page-head';
import { Card } from '@/components/ui/card';
import { db } from '@/db';
import { listNotifications } from '@/lib/notifications/service';
import { avisosDe, hayNuevos } from '@/lib/panel/avisos-fila';
import { getPhotoStorage } from '@/lib/photos/storage';
import { requirePanelSession } from '@/lib/session';
import { AvisosLista } from './avisos-lista';
import { MarkAllReadButton } from './mark-all-read-button';

const TITLE_ID = 'avisos-titulo';

/**
 * Avisos (bloque 5, `avisos`). En el celular es una pantalla hija («LÜMA» y ✕, del armazón). En computadora lo normal
 * es que se despliegue bajo la campana; aquí se llega por la dirección (una liga, un aviso, recargar), sin «dónde
 * estás» (`migasDe` no da nada para `/panel/avisos`).
 */
export default async function AvisosPage() {
  const { real, viewed, viewAsEnded } = await requirePanelSession(); // cada página verifica; el layout no basta
  const member = viewed ?? real; // en "Ver como", los avisos de la persona vista, solo para mirar
  const storage = getPhotoStorage();
  const avisos = avisosDe(await listNotifications(db, member.id, 50), new Date(), (k) => storage.url(k));
  const marcar = !viewed && !viewAsEnded && hayNuevos(avisos);

  return (
    <div className="mx-auto flex w-full max-w-[42.5rem] flex-col gap-4">
      <PageHead id={TITLE_ID} eyebrow="Para ti" title="Avisos" parte className="rise" />
      {avisos.length === 0 ? (
        <Card className="rise gap-0 p-0" style={{ '--i': 1 } as React.CSSProperties}>
          <EmptyState enTarjeta className="px-11 py-16" icon={<Bell />} title="Todo en calma">
            <p>Cuando haya algo para ti, te avisamos aquí y en la campana.</p>
          </EmptyState>
        </Card>
      ) : (
        <>
          {/* Celular: sobre la tarjeta, a la derecha (`.b5-avt`, `-8 0`). Computadora: dentro de la tarjeta de 680, arriba
              de la lista y sin el margen (`.b5-avp .b5-avt`, p5-linea.css:142; `f === 'pagina'`, p5-linea.js:264). Una
              sola se ve a la vez; la escondida no cuenta para el lector. */}
          {marcar && (
            <div className="-my-2 flex justify-end lg:hidden">
              <MarkAllReadButton titleId={TITLE_ID} />
            </div>
          )}
          <Card className="rise gap-0 px-5 py-2 lg:px-6" style={{ '--i': 1 } as React.CSSProperties}>
            {marcar && (
              <div className="hidden justify-end lg:flex">
                <MarkAllReadButton titleId={TITLE_ID} />
              </div>
            )}
            <AvisosLista avisos={avisos} />
          </Card>
        </>
      )}
    </div>
  );
}
