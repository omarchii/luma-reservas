import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { revisarCompraAccion } from '@/app/alumna/_acciones/compra';
import { segundosRestantes } from '@/lib/alumna/espera-textos';
import type { MiLugarEnPago } from '@/lib/compra/lugar';
import { useHoraServidor } from '../espera/reloj';
import { sinRedEsNull } from './ir-a-compra';
import { CONSULTA_TOPE_MS, hayAccionEnCurso, oTope, puedeRecargar } from './tope-accion';

/** Con el reloj en cero el servidor todavía puede esperar un pago (`ESPERA_LUGAR_MS`, 2 min): se pregunta cada 10 s (R4). */
const CADA_MS = 10_000;
/**
 * Los 2 minutos de espera y la vuelta de cada minuto del reloj del servidor que lo cierra, con margen. Después, hasta que vuelva
 * la señal o ella a la página, o lo que diga la siguiente carga.
 */
const TOPE = 20;

const claveDe = (l: MiLugarEnPago) => `${l.saleId}:${l.reformerId}:${l.hasta}`;

/**
 * El tiempo de su lugar apartado, fuera de Pago (N5). El reloj en cero no quiere decir que lo perdió: se le pregunta al
 * servidor por su compra (`revisarCompraAccion`, la misma consulta de Pago) y solo si contesta que lo perdió por tiempo se
 * llama a `alAcabar`, una vez. Si sigue apartado lo dice `lugar`, no `vista.lugarHasta`, que va nulo en «Confirmando», «No se
 * abrió», «Muchos intentos» y «Se cerró». Sin lugar por otra cosa (pagó, lo soltó) solo se relee la página; sin respuesta no se
 * supone nada. Si la página se relee sin él justo al llegar a cero, igual pregunta por el que se veía.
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
  const hasta = vig?.hasta ?? null;
  useEffect(() => {
    if (!clave || !saleId || !hasta) return;
    let vivo = true;
    let veces = 0;
    let enVuelo = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const preguntar = async () => {
      clearTimeout(timer);
      veces += 1;
      enVuelo = true;
      const r = await oTope(sinRedEsNull(revisarCompraAccion(saleId, false)), CONSULTA_TOPE_MS);
      enVuelo = false;
      if (!vivo) return;
      // Next pone en fila las acciones de servidor: mientras la colgada siga, ninguna otra sale. Solo recargar la suelta (como
      // en Pago): con señal, sin una compra empezando ni un «Reservar» en vuelo, y no otra vez seguida.
      if (r === 'tope' && navigator.onLine !== false && !hayAccionEnCurso() && puedeRecargar(saleId)) {
        vivo = false;
        return window.location.reload();
      }
      const compra = r !== 'tope' && r?.ok ? r.data : null;
      // Ya no está apartado, o lo está con más tiempo del que dice esta página (cambió en otro lado). Con la misma hora, el
      // servidor todavía espera un pago o el reloj de este aparato va adelantado: se vuelve a preguntar.
      if (compra && (!compra.lugar || new Date(compra.lugar.hasta).getTime() > Date.parse(hasta))) {
        vivo = false;
        setResuelto(clave);
        setVig(null);
        if (!compra.lugar && compra.vista.porQuePerdio === 'tiempo') avisa.current(saleId);
        return router.refresh();
      }
      if (veces < TOPE) timer = setTimeout(preguntar, CADA_MS);
    };
    /** Volvió la señal o ella a la página: la cuenta empieza de cero y se pregunta ya, sin encimar otra. */
    const otraVez = () => {
      if (!vivo || document.visibilityState === 'hidden') return;
      veces = 0;
      if (!enVuelo) void preguntar();
    };
    void preguntar();
    window.addEventListener('online', otraVez);
    document.addEventListener('visibilitychange', otraVez);
    return () => {
      vivo = false;
      clearTimeout(timer);
      window.removeEventListener('online', otraVez);
      document.removeEventListener('visibilitychange', otraVez);
    };
  }, [clave, saleId, hasta, router]);
}
