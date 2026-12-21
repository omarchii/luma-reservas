'use client';

/* eslint-disable @next/next/no-img-element -- la foto ya sale recortada y comprimida en public/reservas (scripts/fotos-alumna.ts) */
import { Check, ChevronRight, Mail } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import { AButton, aButton } from '@/components/alumna/button';
import { salirDeCompra } from '@/components/alumna/compra/ir-a-compra';
import { useRecargarAlVolver } from '@/components/alumna/compra/use-recargar-al-volver';
import { ET } from '@/components/alumna/et';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { Hora } from '@/components/alumna/hora';
import { IconoApp } from '@/components/alumna/icono-app';
import { AModal, AModalTitle } from '@/components/alumna/modal';
import { useDesktop } from '@/lib/use-desktop';
import type { Hecha } from '@/lib/alumna/hecha';
import type { InstallDevice } from '@/lib/alumna/instalar';
import { puedePreguntarAvisos } from './permiso-avisos';
import { useInclina } from './inclina';
import { PonLumaSheet, useInstallDevice } from './pon-luma';
import { TeRecordamos } from './te-recordamos';
import { marcarVisto, visto } from './visto';

const FOTO = { src: '/reservas/fundadoras.webp', alt: 'Dos amigas brindando en el estudio' };

/**
 * Pagó en línea y su clase quedó reservada (T4 de la compra, `o-hecha-*`): `renglon`, bajo el boleto en celular y tableta;
 * `frase`, la de abajo del boleto en computadora. Con él la pantalla vive en `/compra/<id>`, de donde se sale siempre con
 * carga completa (spec 3b §3).
 */
export type ReciboEnCamino = { renglon: string; frase: string };

/** La palomita de «Reserva confirmada». Ya está puesta al entrar: el efecto es del boleto (D-23, punto 6). */
function Sello() {
  return (
    <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-(--sage)">
      <Check className="size-6" strokeWidth={2} />
    </span>
  );
}

/**
 * Celular y tableta: el boleto con foto en dos piezas (`.b3.fx3-inclinarompe` del dibujo): la clase arriba y, abajo, el
 * talón. Al entrar se mece y la luz pasa; luego se corta el talón y queda rasgado y ladeado. Después se inclina con el
 * dedo y la luz lo sigue (D-23, punto 6). El margen de abajo le deja su lugar a la esquina que baja.
 */
function Boleto({ hecha }: { hecha: Hecha }) {
  const inclina = useInclina();
  return (
    <section aria-label="Tu boleto" className="a-sube mb-4 drop-shadow-[0_6px_22px_rgb(178_102_90/0.12)]" style={{ '--i': 1 } as CSSProperties}>
      {/* Sube la sección; se mece e inclina esta pieza, para que la subida no le gane a la inclinación. */}
      <div className="a-inclina flex flex-col" {...inclina}>
        <div className="a-rasga-a relative overflow-hidden rounded-[24px_24px_3px_3px] bg-(--a-card) px-4 pt-4 pb-5">
          <span aria-hidden className="a-brillo" />
          {/* Desde 600 (D-58) 190 de alto: 520 × 190, la proporción de 350 × 128 del celular. */}
          <figure className="-mx-4 -mt-4 mb-4 h-32 overflow-hidden min-[600px]:h-[190px]">
            <img src={FOTO.src} alt={FOTO.alt} className="size-full object-cover object-[50%_26%]" />
          </figure>
          <div className="flex items-center gap-4">
            <CoachAvatar coach={hecha.coach} size="l" />
            <span className="flex min-w-0 flex-col gap-1">
              <span className={ET}>{hecha.day.long}</span>
              <Hora time={hecha.time} />
              <span className="text-(--a-txt2)">con {hecha.coach.short}</span>
            </span>
          </div>
        </div>
        <div className="a-rasga-b rounded-[3px_3px_24px_24px] bg-(--a-card) px-4 pt-5 pb-4">
          {/* `.kv.tres3` de linea.css: tres columnas `1fr` (no `minmax(0, 1fr)`) con 14 y 12 px. Con lo escrito en un renglón, cada
              columna mide al menos su texto: si a 360 (columnas de 88) uno no cabe («Reformer 10»), no se parte: cede la de en
              medio (C8 horario-reservar-12). A 390 las tres siguen parejas. */}
          <dl className="grid grid-cols-[repeat(3,1fr)] gap-x-3 gap-y-3.5">
            {[
              ['Lugar', `Reformer ${hecha.reformer}`],
              ['Dura', `${hecha.duration} min`],
              [hecha.quedan.label, hecha.quedan.value],
            ].map(([dt, dd]) => (
              <div key={dt}>
                <dt className="text-xs leading-[18px] font-semibold tracking-[.15em] whitespace-nowrap text-(--a-txt2) uppercase">{dt}</dt>
                <dd className="mt-0.5 font-medium whitespace-nowrap">{dd}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

function HechaCelular({ hecha, name, icono, device, onInstalar, recibo }: { hecha: Hecha; name: string; icono: string; device: InstallDevice | null; onInstalar: () => void; recibo?: ReciboEnCamino }) {
  const Liga = recibo ? 'a' : Link;
  return (
    // Desde 600 (D-58, lo pidió el usuario) empieza a 72 de arriba: la barra de un iPhone más los 24 del dibujo.
    <div className="flex flex-col gap-4 px-5 pt-[calc(env(safe-area-inset-top)+24px)] pb-8 min-[600px]:pt-[calc(env(safe-area-inset-top)+72px)] lg:hidden">
      <div className="a-sube flex items-center gap-3.5">
        <Sello />
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className={ET}>Reserva confirmada</p>
          <h1 className="font-heading text-(length:--a-l-h1) leading-[1.1] tracking-[-0.025em]">Te esperamos, {name}.</h1>
        </div>
      </div>
      <Boleto hecha={hecha} />
      {recibo ? (
        <p className="a-sube -mt-1 flex items-start gap-2 text-sm leading-[1.45] text-(--a-txt2)" style={{ '--i': 2 } as CSSProperties}>
          <Mail aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} />
          <span className="[text-wrap:balance]">{recibo.renglon}</span>
        </p>
      ) : null}
      <Liga href="/mis-clases" className={cn(aButton({ block: true }), 'a-sube')} style={{ '--i': 2 } as CSSProperties}>
        Ver mis clases
      </Liga>
      {device ? (
        <button type="button" onClick={onInstalar} className="a-sube flex items-center gap-3 rounded-[24px] border border-transparent bg-(--a-card) p-4 text-left shadow-(--a-card-shadow) outline-none focus-visible:ring-2 focus-visible:ring-ink" style={{ '--i': 3 } as CSSProperties}>
          {/* El ícono que va a quedar en su teléfono (Ajustes › Ícono). */}
          <IconoApp src={icono} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <b className="text-base leading-6 font-medium">Pon LÜMA en tu inicio</b>
            <span className="text-sm leading-[21px] text-(--a-txt2)">
              {/* Una frase por renglón; con lugar para las dos (tableta), seguidas. */}
              <span className="inline-block">Tus clases a un toque.</span> <span className="inline-block">Te decimos cómo.</span>
            </span>
          </span>
          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-background">
            <ChevronRight className="size-4" />
          </span>
        </button>
      ) : null}
      <ul className="a-sube flex flex-col gap-3" style={{ '--i': 3 } as CSSProperties}>
        {hecha.notas.map((n) => (
          <li key={n} className="flex items-center gap-3 rounded-[16px] bg-(--a-card) px-4 py-3 text-sm leading-[21px] font-medium">
            <i aria-hidden className="size-2 shrink-0 rounded-full bg-em-photo" />
            {n}
          </li>
        ))}
      </ul>
      {/* El 4 pone aquí «Invita a una amiga» (spec, sección 1: `hecha`; el diseño no la dibuja: `hecha.inv`, pantallas.js renglón 1414). */}
    </div>
  );
}

/**
 * Computadora: la ventana con el talón suelto en carbón (`hecha3pc` con «inclinarompe»): al entrar el boleto se mece y la
 * luz pasa, luego se corta el talón; después se inclina con el cursor y la luz lo sigue. Sin papelitos (D-23, punto 6).
 */
function HechaVentana({ hecha, name, open, onLeave, frase }: { hecha: Hecha; name: string; open: boolean; onLeave: (to: string) => void; frase: string }) {
  const inclina = useInclina();
  // El foco al abrir va al título (como «¿Te recordamos tu clase?»), no a «Ver mis clases»: sin aro al entrar (`o-hecha-1280`).
  // Sigue dentro de la ventana: con Tab pasa a los botones. La misma ventana de `/clase/<id>/hecha` y de la compra.
  const titulo = useRef<HTMLHeadingElement>(null);
  return (
    <AModal open={open} onClose={() => onLeave(`/?dia=${hecha.date}`)} closeButton={false} initialFocus={titulo} className="lg:w-[760px] lg:shadow-(--a-win)">
      <div className="flex flex-col gap-[18px] px-9 pt-8 pb-7">
        <div className="a-inclina a-inclina-pc relative grid grid-cols-[minmax(0,1fr)_184px] items-stretch" {...inclina}>
          <div className="relative flex flex-col gap-[18px] overflow-hidden rounded-l-[24px] border border-transparent bg-(--a-card) px-7 py-[26px] shadow-(--a-card-shadow)">
            <span aria-hidden className="a-brillo" />
            <figure className="-mx-7 -mt-[26px] h-[118px] overflow-hidden">
              <img src={FOTO.src} alt={FOTO.alt} className="size-full object-cover object-[50%_26%]" />
            </figure>
            <div className="flex items-center gap-3.5">
              <Sello />
              <div className="flex min-w-0 flex-col gap-1.5">
                <p className={ET}>Reserva confirmada</p>
                <AModalTitle ref={titulo} tabIndex={-1} className="font-heading text-[32px] leading-[1.1] tracking-[-0.025em] outline-none">
                  Te esperamos, {name}.
                </AModalTitle>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <CoachAvatar coach={hecha.coach} size="l" />
              <span className="flex min-w-0 flex-col gap-1">
                <span className={ET}>{hecha.day.long}</span>
                <Hora time={hecha.time} />
                <span className="text-(--a-txt2)">
                  con {hecha.coach.short} · {hecha.duration} minutos
                </span>
              </span>
            </div>
          </div>
          <div role="group" aria-label={`Tu reformer ${hecha.reformer}`} className="a-talon flex flex-col items-center justify-center gap-2.5 rounded-[4px_24px_24px_4px] bg-ink">
            <span aria-hidden className="grid h-28 w-24 place-items-center rounded-t-full rounded-b-[14px] bg-background">
              <span className="font-heading text-[60px] leading-none">{hecha.reformer}</span>
            </span>
            <p aria-hidden className="text-xs leading-[18px] font-semibold tracking-[.2em] text-background/80 uppercase">Tu reformer</p>
          </div>
        </div>
        <p className="text-sm text-(--a-txt2)">{frase}</p>
        <div className="grid grid-cols-2 gap-3">
          <AButton onClick={() => onLeave('/mis-clases')}>Ver mis clases</AButton>
          <AButton variant="outline" onClick={() => onLeave(`/?dia=${hecha.date}`)}>
            Seguir en el horario
          </AButton>
        </div>
        {/* El 4 pone aquí «Invita a una amiga» (spec, sección 1; el diseño no la dibuja: `hecha.inv`, pantallas.js renglón 1414). */}
      </div>
    </AModal>
  );
}

/**
 * Reserva hecha y, tras la primera reserva, «¿Te recordamos tu clase?» y «Pon LÜMA en tu inicio» (lecturas 12 a 14).
 * `icono`: la dirección del ícono elegido en Ajustes.
 * `recibo`: solo tras pagar en línea; sin él, nada cambia.
 * Celular: lo que sigue sale solo cuando termina la entrada. Computadora: al dejar la ventana, y luego sigue a donde iba.
 */
export function ReservaHecha({ hecha, name, icono, recibo }: { hecha: Hecha; name: string; icono: string; recibo?: ReciboEnCamino }) {
  const desktop = useDesktop();
  const router = useRouter();
  const device = useInstallDevice();
  const [ventana, setVentana] = useState(true);
  const [paso, setPaso] = useState<'nada' | 'avisos' | 'instalar'>('nada');
  const [destino, setDestino] = useState<string | null>(null);
  // De la compra se sale con carga completa: con «Atrás» volvería con la ventana ya cerrada y el horario suelto detrás.
  useRecargarAlVolver(recibo !== undefined);

  useEffect(() => {
    if (desktop !== false || !hecha.first) return;
    const t = setTimeout(() => {
      if (puedePreguntarAvisos() && !visto('recordatorio')) setPaso('avisos');
      else if (device !== null && !visto('instalar')) setPaso('instalar');
    }, 1200);
    return () => clearTimeout(t);
  }, [desktop, hecha.first, device]);

  const ir = (to: string) => (recibo ? salirDeCompra(to) : router.push(to));

  function leave(to: string) {
    setVentana(false);
    if (hecha.first && puedePreguntarAvisos() && !visto('recordatorio')) {
      setDestino(to);
      setPaso('avisos');
    } else {
      ir(to);
    }
  }

  function avisosListos() {
    marcarVisto('recordatorio');
    if (desktop) {
      setPaso('nada');
      ir(destino ?? `/?dia=${hecha.date}`);
      return;
    }
    setPaso(device !== null && !visto('instalar') ? 'instalar' : 'nada');
  }

  function instalarListo() {
    marcarVisto('instalar');
    setPaso('nada');
  }

  return (
    <>
      <HechaCelular hecha={hecha} name={name} icono={icono} device={device} onInstalar={() => setPaso('instalar')} recibo={recibo} />
      {desktop ? (
        <HechaVentana hecha={hecha} name={name} open={ventana} onLeave={leave} frase={recibo?.frase ?? hecha.frase} />
      ) : null}
      <TeRecordamos open={paso === 'avisos'} desktop={desktop === true} hecha={hecha} icono={icono} onDone={avisosListos} />
      {device ? <PonLumaSheet open={paso === 'instalar'} device={device} onClose={instalarListo} /> : null}
    </>
  );
}
