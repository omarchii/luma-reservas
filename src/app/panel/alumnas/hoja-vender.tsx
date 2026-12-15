'use client';

import { Ticket } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useLayoutEffect, useRef, useState } from 'react';
import { paquetesParaVenderAction, venderPaqueteAction } from '@/app/panel/alumnas/actions';
import { AvisoVentaGuardada } from '@/components/panel/alumnas/como-paga';
import { AvisoSinPaquetes, PasoPago, PasoPaquete } from '@/components/panel/alumnas/pasos-venta';
import { CambiaEncabezado, HojaD33 } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { studioDate } from '@/lib/booking/time';
import { CURVA_UI } from '@/lib/curva';
import type { Ficha } from '@/lib/equipo/ficha';
import type { PaqueteParaVender } from '@/lib/equipo/para-vender';
import { RENGLONES_AJUSTES } from '@/lib/panel/ajustes-registro';
import { guardarVenta, ventaIdAlAbrir } from '@/lib/panel/alumnas/guardar-venta';
import type { EstadoPago } from '@/lib/panel/alumnas/pago';
import {
  YA_QUEDO, abajoDeLaBoleta, avisoVentaGuardada, type AvisoGuardada, bajoTituloDeVenta, cuandoEmpieza, ligaAPaquetes, noSePudo, pagoAlEmpezar, paqueteElegido, textoListoVenta, titulosDeVenta, ventaParaMandar,
  yaLoTenia,
} from '@/lib/panel/alumnas/venta';
import { useContextoDeAlumnas, type PropsDeHoja } from './contexto';
import { salvoRedireccion } from '@/lib/panel/sin-sesion';

/*
 * Vender un paquete desde la ficha (spec 8; bloque 2, `paqueteP`, p2-linea.js:274-283; bloque 6, `pago6`,
 * p6-linea.js:274-283). Dos pasos en la misma hoja (`CambiaEncabezado`): el paquete y «¿Cómo paga …?» (`PasoPaquete` y
 * `PasoPago`, de `pasos-venta.tsx`); el ícono, solo en el primero (respuesta 5 del usuario, 2026-12-09). El `ventaId` nace
 * al montar (cada apertura monta de nuevo) y se queda en los reintentos. Si la red se cae sin respuesta, se guarda como la
 * venta pendiente de esta alumna (`pendientes.ts`) y la hoja que se vuelve a abrir la reusa: el servidor devuelve la primera
 * y no cobra dos veces; al cerrar después de esa falla, la ficha se vuelve a leer (revisión aparte, B1). `VENTA_REPETIDA`
 * no se enseña: «Esta venta ya había quedado guardada.» (respuesta 2). Lo que se manda lo arma `ventaParaMandar`
 * (`pagoParaEnviar` y `armarPaquete`, con `vio`) y qué hacer con la respuesta lo dice `guardarVenta` (las dos con su prueba
 * en Vitest, `tests/alumnas-guardar-venta.test.ts`); un precio o un paquete que cambió se vuelve a leer sin perder lo
 * elegido ni los montos. Los textos, de `venta.ts`. Sin «Deshacer» (spec 8.6). Ningún monto ni forma de pago va a `console`.
 *
 * Lo apartado, grupo G (aprobado el 2026-12-12): sin paquetes a la venta, la hoja entera solo avisa («No hay paquetes a la
 * venta», con la ✕ y sin botones; `AvisoSinPaquetes`, con «Ir a Paquetes» para quien puede cambiarlos); con solo cortesía,
 * «Darle un paquete a …» y «¿Dárselo de cortesía?» (`titulosDeVenta`). La venta repetida dice el texto de hoy (`YA_QUEDO`).
 */

const ICONO_PAQUETE = <Ticket />;
const SIN_PAQUETES = 'No hay paquetes a la venta';

export function HojaVender({ open, onOpenChange }: PropsDeHoja<'vender'>) {
  const { ficha, permisos } = useContextoDeAlumnas();
  const router = useRouter();
  // El último intento de guardar se quedó sin respuesta (red caída): al cerrar, se vuelve a leer la ficha.
  const sinRespuesta = useRef(false);
  // ¿Sigue abierta? La hoja se puede cerrar mientras guarda: si la falla sin respuesta llega ya cerrada, se lee de una vez.
  const abierta = useRef(open);
  useLayoutEffect(() => {
    abierta.current = open;
  }, [open]);
  if (!ficha) return null;
  // Toda forma de cerrar pasa por aquí: la ✕, Esc, tocar fuera y el cierre tras guardar.
  const alCambiar = (abierta: boolean) => {
    if (!abierta && sinRespuesta.current) {
      sinRespuesta.current = false;
      router.refresh();
    }
    onOpenChange(abierta);
  };
  return (
    <HojaD33
      open={open}
      onOpenChange={alCambiar}
      icono={ICONO_PAQUETE}
      titulo={ficha.paquetesParaVender.length === 0 ? SIN_PAQUETES : titulosDeVenta(ficha.puede, ficha.alumna.name).paquete}
      // Con ✕ en sus dos pasos: el del paquete, sin «No, todavía no», que solo salía; «¿Cómo paga …?», con su «Regresar» y la
      // ✕ (D-69; crítica 1, 2026-12-15). Cada paso la pone (`CambiaEncabezado`): mientras guarda, sin ✕. Sin paquetes, con ✕.
      sinSalida
      botones={null}
    >
      <PasosVender
        ficha={ficha}
        liga={ligaAPaquetes(permisos, RENGLONES_AJUSTES)}
        sinRespuesta={(si) => {
          if (si && !abierta.current) {
            sinRespuesta.current = false;
            router.refresh();
          } else sinRespuesta.current = si;
        }}
        cerrar={() => alCambiar(false)}
      />
    </HojaD33>
  );
}

/** `sinRespuesta(true)`: el último intento se quedó sin respuesta; `false`: llegó una. La hoja lo mira al cerrar. */
function PasosVender({ ficha, liga, sinRespuesta, cerrar }: { ficha: Ficha; liga: string | null; sinRespuesta: (si: boolean) => void; cerrar: () => void }) {
  const router = useRouter();
  const quieto = useReducedMotion();
  const puede = { vender: ficha.puede.vender, cortesia: ficha.puede.cortesia };
  const llave = `vender:${ficha.alumna.id}`;
  // La venta pendiente de esta alumna (la red se cayó y la hoja se cerró) o una nueva; la misma en cada reintento.
  const [ventaId] = useState(() => ventaIdAlAbrir(llave));
  const [hoy] = useState(() => studioDate(new Date()));
  const [paquetes, setPaquetes] = useState<PaqueteParaVender[]>(ficha.paquetesParaVender);
  // Abre con el recomendado, como el dibujo (`S.ui.pk || '12'`), si se puede vender.
  const [key, setKey] = useState<string | null>(() => paqueteElegido(ficha.paquetesParaVender, ficha.paquetesParaVender.find((p) => p.recommended)?.key ?? null)?.key ?? null);
  const [paso, setPaso] = useState<'paquete' | 'pago'>('paquete');
  const [pago, setPago] = useState<EstadoPago>(() => pagoAlEmpezar(puede)); // solo cortesía: ya en cortesía
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  // La venta ya había quedado con otra forma (caso 15): la hoja se queda y avisa con cuál.
  // `abajo`: el de la boleta al mandar (la ficha que se vuelve a leer ya trae esta venta).
  const [guardada, setGuardada] = useState<{ aviso: AvisoGuardada; nombre: string; abajo: string } | null>(null);
  const enviando = useRef(false);
  const p = paqueteElegido(paquetes, key);
  const nombre = ficha.alumna.name;
  const titulos = titulosDeVenta(puede, nombre);

  const pagar = async () => {
    if (!p || enviando.current) return;
    const venta = ventaParaMandar(ficha.alumna.id, p, ventaId, pago);
    if (!venta) return; // no cuadra: el botón ya va apagado
    enviando.current = true;
    setGuardando(true);
    setError(null);
    try {
      const v = await guardarVenta(llave, { ventaId }, () => venderPaqueteAction(venta));
      // Sin respuesta, la venta pudo quedar: al cerrar se vuelve a leer la ficha. Con respuesta, ya no hace falta.
      sinRespuesta(v.tipo === 'sin-respuesta');
      switch (v.tipo) {
        case 'bien':
          // Ya estaba en su ficha: es la primera, que el servidor devolvió (se volvió a abrir con la venta pendiente).
          avisarListo(yaLoTenia(ficha, v.data.packageId) ? YA_QUEDO : textoListoVenta(nombre, ficha, p, hoy));
          cerrar();
          return;
        case 'ya-quedo': {
          // La primera sí quedó (la red se cayó a la vuelta y después cambió algo): sin el texto del servidor. Si se cambió la
          // forma de pago, la hoja se queda y dice con cuál quedó (caso 15); si no, el aviso de arriba y se cierra.
          router.refresh();
          const aviso = avisoVentaGuardada(v.guardada, venta.pago);
          if (aviso) return setGuardada({ aviso, nombre: p.name, abajo: abajoDeLaBoleta(ficha, p, hoy) });
          avisarListo(YA_QUEDO);
          cerrar();
          return;
        }
        case 'releer': {
          // Si esta lectura no llega, se queda el error de la venta (que sí llegó).
          const otra = await paquetesParaVenderAction(ficha.alumna.id).catch(salvoRedireccion(() => null));
          if (otra?.ok) {
            setPaquetes(otra.data.paquetes);
            if (!paqueteElegido(otra.data.paquetes, p.key)) setPaso('paquete');
          }
          setError(v.mensaje);
          return;
        }
        case 'error':
          setError(v.mensaje);
          return;
        case 'sin-respuesta':
          setError(v.mensaje ?? noSePudo('guardar'));
          return;
      }
    } finally {
      enviando.current = false;
      setGuardando(false);
    }
  };

  // Sin paquetes a la venta (al abrir o tras volver a leerlos): la hoja solo avisa, con la ✕ y sin botones (D-67).
  if (paquetes.length === 0) {
    return (
      <>
        <CambiaEncabezado icono={ICONO_PAQUETE} titulo={SIN_PAQUETES} sinSalida />
        <AvisoSinPaquetes liga={liga} />
      </>
    );
  }

  if (guardada) return <AvisoVentaGuardada {...guardada} />;

  const arriba = bajoTituloDeVenta(puede, ficha, hoy);
  return (
    <>
      <CambiaEncabezado
        icono={paso === 'pago' ? null : ICONO_PAQUETE}
        titulo={paso === 'pago' ? titulos.pago : titulos.paquete}
        bajoTitulo={paso === 'paquete' ? arriba.bajoTitulo : undefined}
        // «¿Cómo paga …?», sin ícono y al centro, como el dibujo.
        centrado={paso === 'pago'}
        // Con ✕ los dos pasos (D-69; crítica 1, 2026-12-15); mientras guarda, sin ✕, como «Regresar», que tampoco sale.
        sinSalida={!guardando}
      />
      {/* El paso cambia dentro de la hoja, sin volver a subirla (spec 3, «Efectos»). */}
      <motion.div key={paso} initial={quieto ? false : { opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.22, ease: CURVA_UI }}>
        {paso === 'pago' && p ? (
          <PasoPago
            paquete={p}
            abajo={abajoDeLaBoleta(ficha, p, hoy)}
            pago={pago}
            alCambiar={(e) => {
              setPago(e);
              setError(null);
            }}
            puede={puede}
            error={error}
            guardando={guardando}
            alRegresar={() => {
              setError(null);
              setPaso('paquete');
            }}
            alPagar={pagar}
          />
        ) : (
          <PasoPaquete
            paquetes={paquetes}
            elegido={p?.key ?? null}
            alElegir={(k) => {
              setKey(k);
              setError(null);
            }}
            apoyo={p ? cuandoEmpieza(ficha, p, hoy) : null}
            apoyoSiempre={arriba.apoyoSiempre}
            error={error}
            alSeguir={() => {
              if (p) setPaso('pago');
            }}
            seguir={titulos.seguir}
          />
        )}
      </motion.div>
    </>
  );
}
