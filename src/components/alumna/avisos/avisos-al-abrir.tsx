'use client';

import { Bell } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { avisosAlAbrirAction } from '@/app/alumna/_acciones/avisos';
import { AvisoListo, type Aviso } from '@/components/alumna/aviso-listo';
import { columnaVisible } from '@/components/alumna/aviso-tras-textos';
import { AButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { pedirPermisoDeAvisos } from '@/components/alumna/reservar/permiso-avisos';
import { TarjetaEjemplo } from '@/components/alumna/reservar/te-recordamos';
import { esperoAvisos, marcarEsperaAvisos, marcarVisto, visto } from '@/components/alumna/reservar/visto';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import type { ActionResult } from '@/lib/action-result';
import { avisoTrasPermiso, avisosAlAbrir, horasDe, type QuePasaAlAbrir } from '@/lib/alumna/avisos-al-abrir';
import { estaInstalada } from '@/lib/alumna/instalada';
import { studioDate } from '@/lib/booking/time';
import { useDesktop } from '@/lib/use-desktop';

type Datos = { horas: number; ejemplo: string; icono: string };

/**
 * Lo que hace el armazón al abrir (el cuerpo del efecto de `AvisosAlAbrir`); devuelve su limpieza. `salio` se marca solo
 * cuando la hoja sale de verdad: si el efecto vuelve a correr con la acción pendiente (Strict Mode en `next dev`, o cambió
 * `otraHoja` o el ancho a media acción), la respuesta vieja se tira y la nueva corrida vuelve a pedir, y la hoja sale en
 * esa misma apertura. Una vez salida, no vuelve a salir.
 */
export function alAbrir({
  salio,
  decidir,
  esperar,
  pedir,
  salir,
}: {
  salio: { current: boolean };
  decidir: () => QuePasaAlAbrir;
  esperar: () => void;
  pedir: () => Promise<ActionResult<Datos>>;
  salir: (datos: Datos) => void;
}): (() => void) | undefined {
  if (salio.current) return;
  const que = decidir();
  if (que === 'esperar') esperar();
  if (que !== 'preguntar') return;
  let vivo = true;
  void pedir()
    .then((r) => {
      if (!vivo || !r.ok || salio.current) return;
      salio.current = true;
      salir(r.data);
    })
    .catch(() => undefined);
  return () => {
    vivo = false;
  };
}

/**
 * La hoja (`l-avs`). `pidiendo`: el iPhone pregunta. La ✕ no se ve ni se toca, pero guarda su lugar (`.gl-hueco` del
 * dibujo): el título no cambia de ancho ni de renglones. Esc, tocar fuera y deslizar siguen bajando la hoja.
 */
export function HojaAvisosAlAbrir({ datos, open, pidiendo, onClose, onSi }: { datos: Datos; open: boolean; pidiendo: boolean; onClose: () => void; onSi: () => void }) {
  return (
    <ASheet open={open} onClose={onClose}>
      <ASheetHeader
        compact
        // El apoyo va en su renglón, a todo el ancho de la hoja (`.gl-cab+.gl-lead` del dibujo: 8 bajo la cabeza).
        leadAncho
        // La ✕ es el `button` hijo directo de este renglón (`Dialog.Close` de `ASheetHeader`); lo amarra
        // tests/alumna-avisos-al-abrir-hoja.test.tsx.
        className={pidiendo ? '[&>button]:pointer-events-none [&>button]:invisible' : undefined}
        step={<p className={ET}>LÜMA ya está en tu inicio</p>}
        title="¿Te recordamos tus clases?"
        lead={`${horasDe(datos.horas)} antes, y si algo cambia.`}
      />
      <TarjetaEjemplo icono={datos.icono} texto={datos.ejemplo} etiqueta="ejemplo" />
      {/* El botón va suelto, a 16 del ejemplo (`botL` del dibujo, sin el pie de 12 de más). La campana de 20 con trazo 1.5
          (`.ln.gl .hoja .btn .ic`); mientras el iPhone pregunta, el círculo que gira en su lugar (`.ocup` del dibujo). */}
      <AButton block loading={pidiendo} onClick={onSi} className="shrink-0">
        {pidiendo ? null : <Bell aria-hidden strokeWidth={1.5} />}
        Sí, avísame
      </AButton>
    </ASheet>
  );
}

/**
 * «¿Te recordamos tus clases?» la primera vez que abre LÜMA desde su inicio, aunque no haya reservado (C10; `l-avs` de
 * `DIBUJO-l`). Con ✕ y sin «Ahora no» (D-69: no se pierde nada). Mientras el iPhone pregunta, la ✕ se va y su hueco se
 * guarda (`.gl-hueco`: el título no brinca); se sigue bajando deslizando. Sale una vez por aparato: se anota al salir, con
 * la misma marca que Reserva hecha (así esa ya no pregunta). `otraHoja`: al abrir sale otra (el lugar liberado, la meta o
 * el regalo): espera a otro día. Al contestar, el aviso de «Listo» arriba de la columna, como `AvisoTrasTextos`.
 */
export function AvisosAlAbrir({ otraHoja }: { otraHoja: boolean }) {
  const desktop = useDesktop();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [open, setOpen] = useState(false);
  const [pidiendo, setPidiendo] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [columna, setColumna] = useState<Element | null>(null);
  const salio = useRef(false);

  useEffect(() => {
    if (desktop === null) return;
    const hoy = studioDate(new Date());
    return alAbrir({
      salio,
      decidir: () =>
        avisosAlAbrir({
          instalada: estaInstalada(),
          permiso: 'Notification' in window ? Notification.permission : null,
          yaPreguntado: visto('recordatorio'),
          computadora: desktop,
          otraHoja,
          espero: esperoAvisos(),
          hoy,
        }),
      esperar: () => marcarEsperaAvisos(hoy),
      pedir: avisosAlAbrirAction,
      salir: (d) => {
        // Una sola vez por aparato: se anota al salir, aunque cierre la app con la hoja abierta.
        marcarVisto('recordatorio');
        setDatos(d);
        setOpen(true);
      },
    });
  }, [desktop, otraHoja]);

  const si = async () => {
    setPidiendo(true);
    const permiso = await pedirPermisoDeAvisos();
    setPidiendo(false);
    setOpen(false);
    const texto = datos ? avisoTrasPermiso(permiso, horasDe(datos.horas)) : null;
    if (!texto) return;
    setColumna(columnaVisible());
    // Un cuadro después: el contenedor (`role="status"`) ya está en la columna cuando llega el texto.
    requestAnimationFrame(() => setAviso({ texto, n: Date.now(), icono: permiso === 'granted' ? undefined : Bell }));
  };

  const nodo = <AvisoListo aviso={aviso} onClose={() => setAviso(null)} />;
  return (
    <>
      {datos ? <HojaAvisosAlAbrir datos={datos} open={open} pidiendo={pidiendo} onClose={() => setOpen(false)} onSi={si} /> : null}
      {columna?.isConnected ? createPortal(nodo, columna) : nodo}
    </>
  );
}
