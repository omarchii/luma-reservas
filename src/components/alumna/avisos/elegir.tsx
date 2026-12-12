'use client';

import { Bell, Info, Lock, Mail, Smartphone } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type Ref } from 'react';
import { pushKeyAction, removeDeviceAction, saveDeviceAction, savePrefsAction } from '@/app/alumna/_acciones/avisos';
import { browserEnv, pushState, saveAfterPermission, type PushState } from '@/components/alumna/avisos/push-cliente';
import { ET } from '@/components/alumna/et';
import { IconoApp } from '@/components/alumna/icono-app';
import { ANotice } from '@/components/alumna/notice';
import { aTextLink } from '@/components/alumna/text-link';
import { useDesktop } from '@/components/alumna/use-desktop';
import type { NoticePrefs } from '@/lib/avisos/canales';
import { filaApp } from '@/lib/avisos/fila-app';
import { cn } from '@/lib/utils';

type Clave = keyof NoticePrefs;
type Donde = 'canales' | 'temas';

const TEMAS: [Clave, string, string][] = [
  ['recordatorio', 'Recordatorio de tu clase', '3 horas antes'],
  ['lugar', 'Se liberó un lugar', 'De tu lista de espera'],
  ['paquete', 'Tu paquete está por vencer', '5 días antes, o cuando te quedan 2 clases'],
];
// `canalesF` de mas-2f.js, letra por letra.
const COMO_CEL = 'En los ajustes de tu celular: Notificaciones, LÜMA y «Permitir».';
const COMO_PC = 'Toca el candado junto a la dirección, entra a «Notificaciones» y elige «Permitir».';
const minuscula = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** `.tj` con `.sw-l` dentro: blanca, radio 24, 16 a los lados y 4 arriba y abajo (los 16 de la tarjeta menos los 12 de la lista). */
const TARJETA = 'rounded-[24px] border border-transparent bg-(--a-card) px-4 py-1 shadow-(--a-card-shadow)';
/** `.sw-l li`: 60 de alto como mínimo, 10 arriba y abajo, 12 entre el texto y el interruptor, línea fina entre renglones. */
const RENGLON = 'flex min-h-[60px] items-center gap-3 border-t border-(--a-hair) py-2.5 first:border-t-0';
/** `.sw-l .f2-sub`: el renglón chico de abajo, sin línea, 6 px más pegado, 14 px en gris. */
const SUB = '-mt-1.5 flex items-center gap-2.5 pt-2.5 pb-3 text-sm leading-normal text-(--a-txt2)';
/** `.ch.p`: el renglón chico debajo del nombre. */
const CHICO = 'text-sm leading-[1.45] text-(--a-txt2)';

/**
 * `.sw`: 52 × 32, redondo, con contorno; la bolita de 24 a 4 px. Prendido, fondo carbón y la bolita marfil corrida 20.
 * El área de toque crece 6 px arriba y abajo. Guardando (`.sw.ocup`): deshabilitado, a .55 y con el cursor de espera.
 */
function Interruptor({ on, label, ocupado, onChange, ref }: { on: boolean; label: string; ocupado?: boolean; onChange: (v: boolean) => void; ref?: Ref<HTMLButtonElement> }) {
  return (
    <button
      ref={ref}
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={ocupado}
      aria-busy={ocupado || undefined}
      onClick={() => onChange(!on)}
      className={cn(
        'relative h-8 w-[52px] shrink-0 rounded-full outline-none transition-[background-color,box-shadow] duration-300 before:absolute before:inset-x-0 before:-inset-y-1.5 focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 motion-reduce:transition-none',
        on ? 'bg-ink' : 'shadow-[inset_0_0_0_1px_rgb(44_44_44/0.55)]',
        ocupado && 'cursor-progress opacity-55',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'absolute top-1 left-1 size-6 rounded-full [transition:transform_.3s_cubic-bezier(.16,1,.3,1),background-color_.3s_ease] motion-reduce:transition-none',
          on ? 'translate-x-5 bg-background' : 'bg-ink',
        )}
      />
    </button>
  );
}

/** La computadora del dibujo (`IC.compu` de mas-2f.js): pantalla sobre la mesa. Lucide no la trae. */
const Compu = () => (
  <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="hidden size-4 shrink-0 lg:block">
    <path d="M4 5h16v11H4zM2 20h20M9 16v4M15 16v4" />
  </svg>
);

/** El nombre según el ancho, sin esperar a saberlo en el navegador (así no cambia al cargar). */
const Aqui = ({ cel, pc }: { cel: string; pc: string }) => (
  <>
    <span className="lg:hidden">{cel}</span>
    <span className="hidden lg:inline">{pc}</span>
  </>
);

/** `.campo-m.f2-st`: «No pudimos guardar…», en tierra y con su ícono, 12 px debajo de su tarjeta. Es un error: `alert` (A11 del C8). */
function Fallo() {
  return (
    <p role="alert" className="mx-1 mt-3 flex items-start gap-1.5 text-sm leading-[1.4] font-medium text-em">
      <Info aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
      No pudimos guardar el cambio. Inténtalo de nuevo.
    </p>
  );
}

/**
 * «Qué te avisamos» (spec 2A, sección 5; `elegirF` y `canalesF` de mas-2f.js): los dos canales y los tres temas,
 * guardados al tocarlos. Devuelve sus tres partes sueltas («Por dónde», «De qué» y la nota): las separa quien las pone
 * (22 px en celular, 24 en la columna de computadora). `icono`: la dirección del ícono elegido en Ajustes.
 */
export function ElegirAvisos({ prefs: inicial, correo, icono }: { prefs: NoticePrefs; correo: string; icono: string }) {
  const [prefs, setPrefs] = useState(inicial);
  const [push, setPush] = useState<PushState | null>(null);
  const [ocupado, setOcupado] = useState<Partial<Record<Clave, boolean>>>({});
  const [fallo, setFallo] = useState<Partial<Record<Donde, boolean>>>({});
  const [dijoNo, setDijoNo] = useState(false);
  // «Activar aquí»: mientras se guarda este aparato (aunque la cuenta ya esté prendida).
  const [aparato, setAparato] = useState(false);
  const desktop = useDesktop();
  const id = useId();
  // Volver a leer el estado de este aparato (lo deja el efecto): después de guardarlo y cuando cambia el permiso.
  const leerRef = useRef<() => Promise<void>>(async () => undefined);
  // A6 del C8: «Activar aquí» se va al tocarlo; el foco pasa al interruptor de «En la app» (`interruptorApp`). Si mientras
  // se guarda el interruptor se apaga y el navegador suelta el foco, al terminar vuelve a él (`focoApp`), salvo que la
  // alumna ya se haya ido a otra parte.
  const interruptorApp = useRef<HTMLButtonElement>(null);
  const [focoApp, setFocoApp] = useState(0);
  useEffect(() => {
    if (!focoApp) return;
    const sinFoco = !document.activeElement || document.activeElement === document.body;
    if (sinFoco || document.activeElement === interruptorApp.current) interruptorApp.current?.focus();
  }, [focoApp]);

  // El estado de este aparato, y al día si cambia el permiso en los ajustes del navegador. `getRegistration()` y no
  // `readyRegistration()`: esa espera `serviceWorker.ready` sin tope, y si el service worker no se registró, el renglón
  // se quedaría sin estado para siempre.
  useEffect(() => {
    let vivo = true;
    const leer = async () => {
      const env = browserEnv();
      let sub = false;
      if (env.hasPush) {
        const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
        sub = !!(await reg?.pushManager.getSubscription().catch(() => null));
      }
      if (vivo) setPush(pushState(env, sub));
    };
    leerRef.current = leer;
    void leer();
    let estado: PermissionStatus | null = null;
    void navigator.permissions
      ?.query({ name: 'notifications' })
      .then((s) => {
        if (!vivo) return;
        estado = s;
        s.onchange = () => {
          // Si lo permitió en los ajustes, ya no aplica «dijiste que no».
          if (s.state !== 'denied') setDijoNo(false);
          void leer();
        };
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
      if (estado) estado.onchange = null;
    };
  }, []);

  /** Un interruptor: se ve cambiado en seguida; si no se guardó, regresa y lo dice abajo de su tarjeta. */
  const guardar = async (clave: Clave, valor: boolean, donde: Donde) => {
    const antes = prefs[clave];
    setPrefs((p) => ({ ...p, [clave]: valor }));
    setOcupado((o) => ({ ...o, [clave]: true }));
    setFallo((f) => ({ ...f, [donde]: false }));
    const r = await savePrefsAction({ [clave]: valor }).catch(() => ({ ok: false as const }));
    setOcupado((o) => ({ ...o, [clave]: false }));
    // Solo su clave: con dos interruptores seguidos (Next manda las acciones en fila), la respuesta del primero no
    // pisa lo que se ve del segundo mientras se guarda.
    if (r.ok) setPrefs((p) => ({ ...p, [clave]: r.data[clave] }));
    else {
      setPrefs((p) => ({ ...p, [clave]: antes }));
      setFallo((f) => ({ ...f, [donde]: true }));
    }
  };

  /**
   * Prender «En la app» aquí: el permiso y enseguida guardar el aparato (sin otra espera en medio: Safari pierde el
   * toque), y luego la cuenta si estaba apagada. Si dice que no, la cuenta no se toca («Dijo que no», tarea 19): sigue
   * como estaba y solo sale cómo activarlo. Mientras se guarda el aparato, «Guardando…»; si no se pudo, lo dice abajo
   * de la tarjeta. Al terminar se vuelve a leer el estado de este aparato (no se supone).
   */
  const activarAqui = async () => {
    setDijoNo(false);
    let permiso = Notification.permission;
    if (permiso !== 'granted') permiso = await Notification.requestPermission();
    if (permiso !== 'granted') {
      setDijoNo(true);
      return;
    }
    const guardado = saveAfterPermission({ key: pushKeyAction, save: saveDeviceAction, remove: removeDeviceAction }).catch(() => false);
    setAparato(true);
    setFallo((f) => ({ ...f, canales: false }));
    if (!prefs.app) await guardar('app', true, 'canales');
    const ok = await guardado;
    await leerRef.current();
    setAparato(false);
    if (!ok) setFallo((f) => ({ ...f, canales: true }));
  };

  const fila = push ? filaApp(prefs.app, push) : null;
  const cero = !prefs.app && !prefs.email;
  const guardandoApp = !!ocupado.app || aparato;
  // Dijo que no ahora mismo: el interruptor se queda (como la cuenta) aunque `onchange` ya diga «bloqueado».
  const sinInterruptor = !dijoNo && (fila === null || fila === 'bloqueado' || fila === 'instalar' || fila === 'no-disponible');
  const subApp =
    guardandoApp ? 'Guardando…'
    : dijoNo ? null
    : fila === 'apagado-pide' ? 'Al prenderlo, tu navegador te pide permiso'
    : fila === 'bloqueado' ? 'Tu navegador los tiene bloqueados'
    : fila === 'instalar' ? 'Hace falta tenerla en tu inicio'
    : fila === 'no-disponible' ? 'Este navegador no puede mostrar avisos'
    : null;
  const como = (inicio: (s: string) => string) => <Aqui cel={inicio(COMO_CEL)} pc={inicio(COMO_PC)} />;
  // A12 del C8: en celular van bajo el h1 de la página («Qué te avisamos»); en computadora, bajo el h2 de la columna.
  // Mismo aspecto en los dos (`font-sans` quita la letra de los títulos que `globals.css` les pone a h1 y h2).
  const T = desktop ? 'h3' : 'h2';

  return (
    <>
      {/* `.cu-g`: la etiqueta y su tarjeta a 10 px; la etiqueta 4 px adentro en celular (en la columna de computadora, no). */}
      <section aria-labelledby={`${id}-por-donde`} className="flex flex-col gap-2.5">
        <T id={`${id}-por-donde`} className={cn(ET, 'pl-1 font-sans lg:pl-0')}>
          Por dónde
        </T>
        <ul className={TARJETA}>
          <li className={RENGLON}>
            <span className="flex min-w-0 flex-1 flex-col gap-px">
              {/* En computadora el canal se llama «En el navegador» y la línea chica dice dónde (`h-elg-1280` de la 4c). */}
              <b className="font-medium">
                <Aqui cel="En la app" pc="En el navegador" />
              </b>
              {/* Prendido por otro dispositivo y aquí todavía no (`falta-aqui`): «En otro dispositivo» (`e-ya-elg-*`, `h-elg-1280-otro`). */}
              <span className={CHICO}>
                {subApp ?? (fila === 'falta-aqui' ? 'En otro dispositivo' : <Aqui cel="En este dispositivo" pc="En esta computadora" />)}
              </span>
            </span>
            {fila === 'bloqueado' && !dijoNo ? (
              // `.est`: 14 px en gris, el candado de 14.
              <span className="inline-flex shrink-0 items-center gap-1.5 text-sm leading-5 whitespace-nowrap text-(--a-txt2)">
                <Lock aria-hidden className="size-3.5" strokeWidth={2} />
                Bloqueados
              </span>
            ) : sinInterruptor ? null : (
              <Interruptor
                ref={interruptorApp}
                on={prefs.app}
                label={desktop ? 'En el navegador' : 'En la app'}
                ocupado={guardandoApp}
                onChange={(v) => void (v && fila !== 'prendido' && fila !== 'apagado' ? activarAqui() : guardar('app', v, 'canales'))}
              />
            )}
          </li>
          {fila === 'falta-aqui' && !guardandoApp && !dijoNo ? (
            <li className={SUB}>
              <Smartphone aria-hidden className="size-4 shrink-0 lg:hidden" strokeWidth={2} />
              <Compu />
              <span className="min-w-0 flex-1">
                <Aqui cel="En este dispositivo todavía no" pc="En esta computadora todavía no" />
              </span>
              <button
                type="button"
                onClick={() => {
                  interruptorApp.current?.focus();
                  void activarAqui().finally(() => setFocoApp((n) => n + 1));
                }}
                disabled={aparato}
                className={cn(aTextLink, 'shrink-0')}
              >
                <span>Activar aquí</span>
              </button>
            </li>
          ) : null}
          {dijoNo ? (
            <li className={cn(SUB, 'flex-col items-start gap-1')}>
              <span>
                No se prendieron porque dijiste que no. Si cambias de opinión: {como(minuscula)}
              </span>
            </li>
          ) : fila === 'bloqueado' ? (
            <li className={cn(SUB, 'flex-col items-start gap-1')}>
              <b className="font-medium text-ink">Cómo activarlos</b>
              <span>
                {como((s) => s)} Mientras, te llegan por correo.
              </span>
            </li>
          ) : null}
          {fila === 'instalar' ? (
            <li className={SUB}>
              <IconoApp src={icono} className="size-7 rounded-[8px]" />
              <span className="min-w-0 flex-1">Pon LÜMA en tu inicio para recibirlos</span>
              <Link href="/instalar" className={cn(aTextLink, 'shrink-0')}>
                <span>Ver cómo</span>
              </Link>
            </li>
          ) : null}
          {fila === 'no-disponible' ? (
            <li className={SUB}>
              <Mail aria-hidden className="size-4 shrink-0" strokeWidth={2} />
              <span className="min-w-0 flex-1">Aquí te llegan por correo.</span>
            </li>
          ) : null}
          <li className={RENGLON}>
            <span className="flex min-w-0 flex-1 flex-col gap-px">
              <b className="font-medium">Correo</b>
              <span className={cn(CHICO, '[overflow-wrap:anywhere]')}>{ocupado.email ? 'Guardando…' : correo}</span>
            </span>
            <Interruptor on={prefs.email} label="Correo" ocupado={ocupado.email} onChange={(v) => void guardar('email', v, 'canales')} />
          </li>
        </ul>
        {fallo.canales ? <Fallo /> : null}
        {cero ? (
          <ANotice icon={Bell} live className="-mt-1">
            Con los dos apagados, tus avisos solo quedan en la campana.
          </ANotice>
        ) : null}
      </section>

      <section aria-labelledby={`${id}-de-que`} className="flex flex-col gap-2.5">
        <T id={`${id}-de-que`} className={cn(ET, 'pl-1 font-sans lg:pl-0')}>
          De qué
        </T>
        <ul className={TARJETA}>
          {TEMAS.map(([k, titulo, detalle]) => (
            <li key={k} className={RENGLON}>
              <span className="flex min-w-0 flex-1 flex-col gap-px">
                <b className="font-medium">{titulo}</b>
                <span className={CHICO}>{ocupado[k] ? 'Guardando…' : detalle}</span>
              </span>
              <Interruptor on={prefs[k]} label={titulo} ocupado={ocupado[k]} onChange={(v) => void guardar(k, v, 'temas')} />
            </li>
          ))}
        </ul>
        {fallo.temas ? <Fallo /> : null}
      </section>

      <ANotice>Si el estudio cancela tu clase o contesta tu pausa, te avisamos siempre por donde tengas prendido.</ANotice>
    </>
  );
}
