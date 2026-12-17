'use client';

import { Check, Compass, Copy, Download } from 'lucide-react';
import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { AButton, aButton } from '@/components/alumna/button';
import { AButtonError } from '@/components/alumna/button-error';
import { ADesplegable } from '@/components/alumna/desplegable';
import { ET } from '@/components/alumna/et';
import { ANotice } from '@/components/alumna/notice';
import { AYUDA_ABIERTA, NoAparece, PasosIphone, PasosLista, pasosDeAndroid, type Paso } from '@/components/alumna/reservar/pon-luma';
import { aTextLink } from '@/components/alumna/text-link';
import { INSTALADA_MQ, estaInstalada } from '@/lib/alumna/instalada';
import { EVENTO_INSTALABLE, installLead, instalarCaso, type InstalarCaso, type IphoneDevice } from '@/lib/alumna/instalar';
import { cn } from '@/lib/utils';

/** Lo que guarda `CAPTURA_INSTALAR` (src/lib/alumna/instalar.ts). */
type Ofrecimiento = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
type ConInstalar = Window & { __lumaInstalar?: Ofrecimiento; __lumaInstalada?: boolean };
const w = () => window as ConInstalar;

function suscribir(cambio: () => void) {
  const standalone = window.matchMedia(INSTALADA_MQ);
  window.addEventListener(EVENTO_INSTALABLE, cambio);
  standalone.addEventListener('change', cambio);
  return () => {
    window.removeEventListener(EVENTO_INSTALABLE, cambio);
    standalone.removeEventListener('change', cambio);
  };
}

/**
 * El caso, afinado en el navegador: ya instalada si se abrió desde el inicio o si acaba de instalarla, y el iPad, que el
 * servidor no distingue de una Mac (aquí sí: su pantalla se toca).
 */
function useCaso(inicial: InstalarCaso): InstalarCaso {
  return useSyncExternalStore(
    suscribir,
    () => instalarCaso(navigator.userAgent, estaInstalada() || w().__lumaInstalada === true, navigator.maxTouchPoints),
    () => inicial,
  );
}

/** ¿El navegador ofreció instalar? (Chrome de Android, `beforeinstallprompt`.) */
function usePuedeInstalar(): boolean {
  return useSyncExternalStore(suscribir, () => !!w().__lumaInstalar, () => false);
}

/** Dos frases que no se parten: si no caben juntas (a 360), una por renglón; a 390, en uno (`g-ins-*` de la 4c). */
const FIN = (
  <span className="block">
    <span className="inline-block">Ábrela desde tu inicio.</span> <span className="inline-block">Te pedirá entrar una vez.</span>
  </span>
);

/** Los tres pasos de quien la abrió dentro de otra app (`inapp` del dibujo). */
const PASOS_OTRA_APP: Paso[] = [
  { que: 'Copia la liga', donde: 'Con el botón de abajo', icon: Copy },
  {
    que: (
      <>
        Abre <b className="font-medium">Safari</b>
      </>
    ),
    donde: 'El navegador de tu iPhone',
    icon: Compass,
  },
  { que: 'Pégala en la dirección', donde: 'Y ahí sigues los pasos', icon: Check },
];

/** Copia sin el portapapeles moderno (lo bloquean algunas apps por dentro). */
function copiaVieja(texto: string): boolean {
  const t = document.createElement('textarea');
  t.value = texto;
  t.setAttribute('readonly', '');
  t.style.position = 'fixed';
  t.style.opacity = '0';
  document.body.append(t);
  t.select();
  try {
    return document.execCommand('copy');
  } finally {
    t.remove();
  }
}

/** «Copiar la liga» (`btn sec w` del dibujo): pasa a «Liga copiada» con palomita. */
function CopiarLiga({ liga }: { liga: string }) {
  const [estado, setEstado] = useState<'listo' | 'copiada' | 'fallo'>('listo');
  async function copiar() {
    try {
      await navigator.clipboard.writeText(liga);
      setEstado('copiada');
    } catch {
      setEstado(copiaVieja(liga) ? 'copiada' : 'fallo');
    }
  }
  return (
    // `text-left`: en iPhone va dentro de un bloque centrado (`.f2-ig`); el aviso, como todos, alineado con su ícono.
    <div className="flex flex-col gap-2 text-left">
      <AButton variant="outline" block onClick={copiar} failed={estado === 'fallo'} aria-describedby={estado === 'fallo' ? 'copiar-error' : undefined} className="[&_svg]:size-[18px]">
        {estado === 'copiada' ? <Check aria-hidden /> : <Copy aria-hidden />}
        {estado === 'copiada' ? 'Liga copiada' : 'Copiar la liga'}
      </AButton>
      {estado === 'fallo' ? <AButtonError id="copiar-error">No se pudo copiar. La liga es {liga.replace(/^https?:\/\//, '')}</AButtonError> : null}
      <span role="status" className="sr-only">
        {estado === 'copiada' ? 'Liga copiada' : ''}
      </span>
    </div>
  );
}

async function instalar() {
  const e = w().__lumaInstalar;
  if (!e) return;
  // Se usa una sola vez: si dice que no, quedan los pasos del menú.
  w().__lumaInstalar = undefined;
  try {
    await e.prompt();
    const { outcome } = await e.userChoice;
    if (outcome === 'accepted') w().__lumaInstalada = true;
  } catch {
    // Sin `preventDefault()`, la barrita de Chrome puede haber gastado el ofrecimiento: `prompt()` falla
    // (InvalidStateError). Quedan los pasos del menú.
  } finally {
    window.dispatchEvent(new Event(EVENTO_INSTALABLE));
  }
}

function EnIPhone({ device, liga }: { device: IphoneDevice; liga: string }) {
  return (
    <div className="flex flex-col gap-4">
      <PasosIphone device={device} />
      <ANotice>{FIN}</ANotice>
      <NoAparece />
      {/* Ayuda a la vista: no se puede saber con certeza desde qué app la abrió. */}
      <div className="flex flex-col gap-2.5 pt-1.5 text-center">
        <p className="text-sm leading-[1.45] text-(--a-txt2)">¿La abriste desde otra app? Ábrela en Safari.</p>
        <CopiarLiga liga={liga} />
      </div>
    </div>
  );
}

function EnOtraApp({ liga }: { liga: string }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-[1.45] text-(--a-txt2)">Desde aquí no se puede.</p>
      <PasosLista pasos={PASOS_OTRA_APP} />
      <CopiarLiga liga={liga} />
    </div>
  );
}

function AndroidConBoton() {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-(--a-txt2)">Tu teléfono te pregunta si la quieres instalar. Di que sí y queda junto a tus otras apps.</p>
      <AButton block onClick={instalar} className="[&_svg]:size-[18px]">
        <Download aria-hidden />
        Instalar LÜMA
      </AButton>
      <ANotice>{FIN}</ANotice>
      <ADesplegable id="no-pasa" pregunta="¿No pasa nada al tocarlo?" className={AYUDA_ABIERTA}>
        <b>Hazlo desde el menú</b>
        <p>Toca los tres puntos de tu navegador y elige «Instalar app» o «Agregar a pantalla principal».</p>
      </ADesplegable>
    </div>
  );
}

function AndroidPasos() {
  return (
    <div className="flex flex-col gap-4">
      <PasosLista pasos={pasosDeAndroid()} />
      <ANotice>{FIN}</ANotice>
    </div>
  );
}

function YaInstalada() {
  return (
    <div className="flex flex-col items-center gap-2.5 pt-10 text-center">
      <span aria-hidden className="grid size-14 place-items-center rounded-full bg-(--a-card) shadow-(--a-card-shadow)">
        <Check className="size-6" strokeWidth={1.6} />
      </span>
      <p className="font-medium">Ya tienes LÜMA en tu inicio.</p>
      <p className="text-sm leading-[1.45] text-(--a-txt2)">Ábrela desde ahí: tus clases quedan a un toque.</p>
      <Link href="/" className={cn(aButton({ block: true }), 'mt-3.5')}>
        Ir a reservar
      </Link>
    </div>
  );
}

/** `instpc` del dibujo: el mismo QR de Tu cuenta, al centro. */
function EnComputadora({ host, qr }: { host: string; qr: string }) {
  return (
    // `.ln.pc .pag` (24 arriba, 72 abajo) con `.f2-insp-m` centrado: la tarjeta queda 24 px más arriba que con 40 y 40.
    <main className="grid flex-1 place-items-center px-10 pt-6 pb-[72px]">
      <section aria-labelledby="instalar-t" className="flex max-w-[760px] items-center gap-10 rounded-[24px] bg-(--a-card) p-10 shadow-(--a-card-shadow)">
        <div data-qr className="size-[220px] shrink-0 rounded-[24px] bg-background p-3.5 text-ink [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: qr }} />
        <div className="flex flex-col gap-3">
          <p className={ET}>Pon LÜMA en tu inicio</p>
          <h1 id="instalar-t" className="font-heading text-[28px] leading-[1.1] tracking-normal">
            Ábrela en tu celular.
          </h1>
          <p className="text-(--a-txt2)">Apunta la cámara de tu celular a este código. Ahí te decimos cómo ponerla en tu inicio.</p>
          <p className="text-sm leading-[1.45] text-(--a-txt2)">
            O escribe en su navegador: <b className="font-medium text-ink [overflow-wrap:anywhere]">{host}/instalar</b>
          </p>
          <div>
            <Link href="/" className={aTextLink}>
              <span>Ir al horario</span>
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

/**
 * «Pon LÜMA en tu inicio» (`/instalar`, pantalla E del 2f). El servidor decide el caso con el agente de usuario
 * (`inicial`). Aquí se afina: ya instalada, y el botón de Android si el navegador ofreció instalar.
 * `liga` es la dirección completa para copiar; `host`, la que se escribe; `qr`, el SVG del QR (servidor).
 */
export function InstalarVista({ inicial, liga, host, qr }: { inicial: InstalarCaso; liga: string; host: string; qr: string }) {
  const caso = useCaso(inicial);
  const boton = usePuedeInstalar();
  if (caso === 'computadora') return <EnComputadora host={host} qr={qr} />;

  const lead = caso === 'ya' ? null : caso === 'otra-app' ? 'Primero ábrela en Safari' : caso === 'android' && boton ? 'En Android · 1 toque' : installLead(caso);
  return (
    // Con ancho máximo: también la abren una tableta Android acostada o la app instalada en computadora (caso `ya`). El iPad
    // (`data-ipad`, solo por aparato: la tableta Android sigue como estaba) lleva el contenido de 512 a 128 de la orilla
    // (`l-ipa-768`); `page.tsx` alinea la marca con él.
    <main data-ipad={caso === 'ipad' ? '' : undefined} className="mx-auto flex w-full max-w-[560px] flex-col gap-4 px-5 pt-2 pb-10 min-[600px]:max-lg:data-ipad:max-w-[512px] min-[600px]:max-lg:data-ipad:px-0">
      <div className="flex flex-col gap-1.5">
        {lead ? <p className={ET}>{lead}</p> : null}
        <h1 className="font-heading text-(length:--a-l-h1) leading-[1.1] tracking-[-0.025em]">Pon LÜMA en tu inicio.</h1>
      </div>
      {caso === 'ya' ? <YaInstalada /> : caso === 'otra-app' ? <EnOtraApp liga={liga} /> : caso === 'android' ? boton ? <AndroidConBoton /> : <AndroidPasos /> : <EnIPhone device={caso} liga={liga} />}
    </main>
  );
}
