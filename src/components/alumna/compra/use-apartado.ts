import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { revisarCompraAccion } from '@/app/alumna/_acciones/compra';
import { segundosRestantes } from '@/lib/alumna/espera-textos';
import type { MiLugarEnPago } from '@/lib/compra/lugar';
import { useHoraServidor } from '../espera/reloj';
import { sinRedEsNull } from './ir-a-compra';

/** Con el reloj en cero el servidor todavía puede esperar un pago (`ESPERA_LUGAR_MS`, 2 min): se pregunta cada 10 s (R4). */
const CADA_MS = 10_000;
/** Los 2 minutos de espera y uno más; después, lo que diga la siguiente carga. */
const TOPE = 18;

const claveDe = (l: MiLugarEnPago) => `${l.saleId}:${l.reformerId}:${l.hasta}`;

/**
 * El tiempo de su lugar apartado, fuera de Pago (N5). El reloj en cero no quiere decir que lo perdió: se le pregunta al
 * servidor por su compra (`revisarCompraAccion`, la misma consulta de Pago) y solo si contesta que lo perdió por tiempo se
 * llama a `alAcabar`, una vez. Sin lugar por otra cosa (pagó, lo soltó) solo se relee la página; sin respuesta no se supone
 * nada. Si la página se relee sin él justo al llegar a cero, igual pregunta por el que se veía.
 */
export function useApartadoAcabo(pagando: MiLugarEnPago | null, ahora: string, alAcabar: (saleId: string) => void): void {
  const router = useRouter();
  const [vig, setVig] = useState<MiLugarEnPago | null>(pagando);
  /** El que ya se resolvió: no se vuelve a vigilar mientras la página trae todavía sus datos de antes. */
  const [resuelto, setResuelto] = useState<string | null>(null);
  const servidor = useHoraServidor(ahora, vig !== null);
  const cero = vig !== null && segundosRestantes(vig.hasta, servidor) <= 0;
  const entra = pagando && claveDe(pagando) !== resuelto ? pagando : null;
  // Uno nuevo (o el mismo con otro tiempo) sustituye al que se vigilaba; si se fue antes del cero, ya no se vigila.
  if (entra ? !vig || claveDe(entra) !== claveDe(vig) : vig !== null && !cero) setVig(entra);

  const avisa = useRef(alAcabar);
  useEffect(() => {
    avisa.current = alAcabar;
  });
  const clave = cero && vig ? claveDe(vig) : null;
  const saleId = vig?.saleId ?? null;
  useEffect(() => {
    if (!clave || !saleId) return;
    let vivo = true;
    let veces = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const preguntar = async () => {
      veces += 1;
      const r = await sinRedEsNull(revisarCompraAccion(saleId, false));
      if (!vivo) return;
      const compra = r?.ok ? r.data : null;
      if (compra && !compra.vista.lugarHasta) {
        setResuelto(clave);
        setVig(null);
        if (compra.vista.porQuePerdio === 'tiempo') avisa.current(saleId);
        return router.refresh();
      }
      // Sigue apartado y con más tiempo del que dice esta página (lo pasó a otra compra o reformer en otro lado).
      if (compra && !compra.vista.revisandoLugar) {
        setResuelto(clave);
        setVig(null);
        return router.refresh();
      }
      if (veces < TOPE) timer = setTimeout(preguntar, CADA_MS);
    };
    void preguntar();
    return () => {
      vivo = false;
      clearTimeout(timer);
    };
  }, [clave, saleId, router]);
}
