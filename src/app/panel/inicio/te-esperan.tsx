'use client';

import { Banknote, Check, Clock, Globe, Pencil, Phone, TriangleAlert, type LucideIcon } from 'lucide-react';
import { AnimatePresence, motion, PresenceContext, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from 'react';
import { Copo } from '@/components/alumna/copo';
import { Arco } from '@/components/kit/arco';
import { avisarListo } from '@/components/panel/listo';
import { usePublish } from '@/components/publish/publish-provider';
import { Button, buttonVariants } from '@/components/ui/button';
import { CURVA_UI } from '@/lib/curva';
import { hrefDeClase } from '@/lib/equipo/inicio/enlaces';
import { sinClasesNiAlumnas } from '@/lib/panel/inicio-puesto';
import type { Tarjeta } from '@/lib/equipo/inicio/te-esperan';
import { useDesktop } from '@/lib/use-desktop';
import { cn } from '@/lib/utils';
import { enteradaAction } from './actions';
import { HojaDeTarjeta, type TarjetaConHoja } from './hoja-de-tarjeta';
import { Marco } from './marco';
import { seConfunde } from './nombres';
import { claveDe, deLaPublicacion, errorDeTarjeta, textoDeTarjeta, type FalloDeTarjeta } from './te-esperan-textos';
import type { PropsVista } from './vistas';
import { siRedirige } from '@/lib/panel/sin-sesion';

const ICONO: Record<Tarjeta['tipo'], LucideIcon> = { pagos: Banknote, pausa: Copo, perfil: Pencil, publicar: Globe, no_se_entero: Phone, pasa_lista: Check, su_clase: Clock };

/** El botón de una tarjeta: de 48 y a todo el ancho en celular (`.d-pc .c-bt`, libre-d.css:116); de 44 en computadora (`.d-ch`, :102). */
const BOTON = 'max-lg:mt-3 max-lg:w-full lg:h-11 lg:px-5 lg:text-[0.875rem]';

/**
 * «Te esperan» (spec 5.2): una tarjeta por cosa que pide respuesta. En celular se deslizan de lado, con el ícono, el texto y
 * el botón al centro (`.d-pc.d-pcc.d-pcm`, libre-d.css:110-116, 554-557: la variante elegida va sin el renglón de abajo); en
 * computadora van en lista (`.d-pe`, libre-d.css:93-102). «Cambios sin publicar» (con «La última vez no se pudo publicar» si
 * falló) se suma aquí, al final: el armazón ya sabe cuántos son y si falló la última (`usePublish`) y se pone al día solo al publicar.
 */
export function TeEsperan(props: PropsVista<'te-esperan'>) {
  const { view } = usePublish();
  return <ListaTeEsperan {...props} publicar={deLaPublicacion(view)} />;
}

/** «Te esperan» con la tarjeta de publicar ya decidida. El muestrario la usa para enseñar la falla al publicar, que la semilla no trae. */
export function ListaTeEsperan({ datos, ahora, permisos, publicar }: PropsVista<'te-esperan'> & { publicar: Extract<Tarjeta, { tipo: 'publicar' }> | null }) {
  // Las que ya se contestaron: se quitan aquí mismo, sin esperar a que el servidor mande la lista nueva.
  const [quitadas, setQuitadas] = useState<readonly string[]>([]);
  const [abierta, setAbierta] = useState<TarjetaConHoja | null>(null);
  const zona = useRef<HTMLDivElement>(null);
  const seFue = useRef<{ clave: string; orden: string[]; deHoja: boolean } | null>(null);

  const tarjetas: Tarjeta[] = [...datos, ...(publicar ? [publicar] : [])].filter((t) => !quitadas.includes(claveDe(t)));
  // La falla al publicar con que cargó la página ya estaba: su aviso va quieto. En cuanto se va (se publica otra vez, o ya no
  // quedan cambios), cualquier falla que llegue con el Inicio abierto aparece con su efecto. Se ajusta al dibujar, no en un
  // efecto: así el aviso que llega ya nace sabiendo que no es de la carga.
  const [falloAlCargar, setFalloAlCargar] = useState(() => !!publicar?.fallo);
  if (falloAlCargar && !publicar?.fallo) setFalloAlCargar(false);

  // Al irse una, el botón que se tocó ya no está: el foco va al de la que sigue, si no al de la de antes y, sin ninguna, al
  // título. Si mientras tanto la persona se movió a otra parte (otra tarjeta, otra hoja), no se le quita ni se le cierra.
  // Una respuesta puede llegar tarde: se mira lo que hay ahora, no lo que había al tocar (ya puede estar abierta otra hoja). Si
  // el servidor mandó la lista nueva antes, la de la hoja abierta ya no viene: se guarda la de antes, para saber cuál seguía.
  const alDia = useRef({ tarjetas, abierta });
  useLayoutEffect(() => {
    const seFueAntes = abierta !== null && !tarjetas.some((x) => claveDe(x) === claveDe(abierta));
    alDia.current = { tarjetas: seFueAntes ? alDia.current.tarjetas : tarjetas, abierta };
  });
  const quitar = (t: Tarjeta) => {
    const { tarjetas, abierta } = alDia.current;
    const claves = tarjetas.map(claveDe);
    const clave = claveDe(t);
    const i = claves.indexOf(clave);
    seFue.current = { clave, orden: [...claves.slice(i + 1), ...claves.slice(0, i).reverse()], deHoja: abierta !== null && claveDe(abierta) === clave };
    setQuitadas((q) => [...q, clave]);
    setAbierta((a) => (a && claveDe(a) === clave ? null : a));
  };
  useEffect(() => {
    const ida = seFue.current;
    seFue.current = null;
    const z = zona.current;
    if (!ida || !z) return;
    const una = (clave: string) => `[data-tarjeta="${CSS.escape(clave)}"]`;
    const enFoco = document.activeElement;
    if (enFoco && enFoco !== document.body && !enFoco.closest(una(ida.clave)) && !(ida.deHoja && enFoco.closest('[role="dialog"]'))) return;
    // Sin mover la página; con el teclado, la tira de celular se acomoda sola (`onFocus` de la tarjeta).
    for (const clave of ida.orden) {
      const boton = [...z.querySelectorAll<HTMLElement>(`${una(clave)} :is(button, a)`)].find((b) => b.checkVisibility());
      if (boton) return boton.focus({ preventScroll: true });
    }
    sinTarjetas(z, document)?.focus({ preventScroll: true });
  }, [quitadas]);

  const hay = tarjetas.length > 0;
  const alumnas = tarjetas.flatMap((t) => ('alumna' in t ? [t.alumna] : []));
  // Un puesto sin clases ni alumnas (spec 5.3): sin tarjetas, «Te esperan» no se pinta, ni con «Nada te espera». La raíz y la
  // hoja siguen en su lugar (solo se quita el marco): si se acaba de contestar la última, la hoja no se desmonta y baja entera.
  // Se mira en `permisos` y no en un prop, para que «Intentar de nuevo» (que vuelve a pintar con `VISTAS` y solo
  // `PropsVista`) lo respete. `data-te-esperan`: sin el marco la caja queda vacía (las hojas van en un portal) y el Inicio
  // del puesto la esconde.
  const delPuesto = sinClasesNiAlumnas(new Set(permisos));
  const pinta = hay || !delPuesto;
  // IMPORTANTE: la raíz (`<div ref={zona}>`) y `HojaDeTarjeta` quedan SIEMPRE en el mismo lugar del árbol; solo el `Marco` va
  // dentro de `pinta`. Si se escribiera `if (!pinta) return <div …>{hoja}</div>`, el HTML sería igual, pero la hoja cambiaría
  // de lugar, React la volvería a montar y, al contestar la última pausa desde la hoja, desaparecería de golpe y el foco
  // caería en el `body`. La prueba de Vitest solo mira el HTML: este comentario es la guardia del lugar.
  return (
    <div ref={zona} data-te-esperan="">
      {pinta && (
      <Marco id="te-esperan" titulo="Te esperan" cuenta={hay ? tarjetas.length : undefined} enTarjeta={!hay}>
        {hay ? (
          // `data-desliza`: el gesto de regresar no empieza aquí (use-regresar-deslizando.ts). El aire de arriba y de abajo
          // (4 y 10 en el dibujo) va más grande, con margen negativo: lo que se desliza corta, y la sombra no cabía. En tableta
          // las tarjetas se reparten el ancho, 168 como mínimo; si no caben, la tira empieza en el margen y se desliza
          // (`.p9-tab .d-car`, p9-inicio.css:108-109).
          <ul
            data-desliza=""
            className={cn(
              'relative -mx-6 -mt-4 -mb-4.5 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-6 [scrollbar-width:none] pt-5 pb-7 min-[600px]:max-lg:grid min-[600px]:max-lg:auto-cols-[minmax(168px,1fr)] min-[600px]:max-lg:grid-flow-col lg:mx-0 lg:-mt-1.5 lg:mb-0 lg:flex-col lg:gap-0 lg:overflow-visible lg:p-0 [&::-webkit-scrollbar]:hidden',
              // En el Inicio de un puesto, una sola tarjeta va al centro en tableta, de 360 como máximo (`.p13-tab .d-car.uno`, p13-faltantes.css:65-66).
              delPuesto && tarjetas.length === 1 && 'min-[600px]:max-lg:flex min-[600px]:max-lg:justify-center min-[600px]:max-lg:[&>li]:w-[min(100%,22.5rem)]',
              // En computadora, el título de cada renglón en renglones parejos si parte en dos (`.pn.pc .p13-es .d-pe b`,
              // p13-faltantes.css:94; aprobado el 2026-12-13, bloque 13, vuelta 2). Solo en el Inicio de un puesto: el dibujo no lo pone en los otros.
              delPuesto && 'lg:[&>li>div>p:first-child]:text-balance',
            )}
          >
            <AnimatePresence initial={false}>
              {tarjetas.map((t) => (
                <UnaTarjeta key={claveDe(t)} t={t} ahora={ahora} conApellido={'alumna' in t && seConfunde(t.alumna, alumnas)} sola={tarjetas.length === 1} avisoQuieto={falloAlCargar} alAbrir={setAbierta} alQuitar={() => quitar(t)} />
              ))}
            </AnimatePresence>
          </ul>
        ) : (
          <NadaTeEspera titulo="Nada te espera" renglon="Cuando alguien pida algo, aparece aquí." />
        )}
      </Marco>
      )}
      <HojaDeTarjeta tarjeta={abierta} conApellido={abierta !== null && seConfunde(abierta.alumna, alumnas)} ahora={ahora} alCerrar={() => setAbierta(null)} alQuitar={quitar} />
    </div>
  );
}

/** Lo que tiene lo que se usa aquí de `Element` y `Document`: así la prueba lo arma sin navegador. */
type Busca = Pick<ParentNode, 'querySelector'>;
/**
 * Adónde va el foco cuando ya no queda ninguna tarjeta: al título de «Te esperan». En el Inicio de un puesto sin clases ni
 * alumnas «Te esperan» se va entero; entonces al título de «Hacer algo», la pieza de arriba, y si tampoco está, al contenido
 * (`main#contenido`, que recibe el foco). Nunca se queda en la nada (el `body`).
 */
export function sinTarjetas(zona: Busca, doc: Busca): HTMLElement | null {
  return zona.querySelector<HTMLElement>('h2') ?? doc.querySelector<HTMLElement>('#ini-hacer-algo') ?? doc.querySelector<HTMLElement>('#contenido');
}

/** `avisoQuieto`: el aviso ya estaba al cargar la página, no llega (solo cuenta al montarse el aviso). */
export type PropsTarjeta = { t: Tarjeta; ahora: Date; conApellido: boolean; sola: boolean; avisoQuieto: boolean; alAbrir: (t: TarjetaConHoja) => void; alQuitar: () => void };

/** Exportada solo para la prueba de que el aviso que llega entra suave (tests/inicio-te-esperan-aviso.test.tsx). */
export function UnaTarjeta({ t, ahora, conApellido, sola, avisoQuieto, alAbrir, alQuitar }: PropsTarjeta) {
  const { que, renglon, aviso, boton } = textoDeTarjeta(t, ahora, conApellido);
  const [fallo, setFallo] = useState<FalloDeTarjeta | null>(null);
  // ¿Ancho de computadora? Para el texto del error, que cambia con el ancho; en el servidor y al hidratar, no (el error solo sale después de tocar).
  const computadora = useDesktop() ?? false;
  const error = fallo && errorDeTarjeta(fallo, computadora);
  const Icono = ICONO[t.tipo];
  const quieta = useReducedMotion();
  const idError = `${claveDe(t)}-error`;
  return (
    // La que se va se desvanece y las demás toman su lugar, como los cambios por publicar; con movimiento reducido, nada.
    <motion.li
      data-tarjeta={claveDe(t)}
      layout={quieta ? false : 'position'}
      exit={quieta ? undefined : { opacity: 0 }}
      transition={{ duration: 0.25, ease: CURVA_UI }}
      // Con el teclado, la tarjeta del botón se centra: el navegador la dejaba a medias, por el `snap` de la tira.
      onFocus={(e) => e.target.matches(':focus-visible') && e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center' })}
      className={cn(
        '@container/tarjeta flex shrink-0 snap-center flex-col items-center gap-1 rounded-card bg-surface p-3.5 text-center shadow-card',
        sola ? 'w-full' : 'w-[11.75rem] min-[600px]:max-lg:w-auto',
        'lg:min-h-16 lg:w-auto lg:flex-row lg:gap-3.5 lg:rounded-none lg:border-t lg:border-line lg:bg-transparent lg:px-0 lg:py-2.5 lg:text-left lg:shadow-none lg:first:border-t-0',
      )}
    >
      <span aria-hidden className="grid size-10 shrink-0 place-items-center lg:@max-[22rem]/tarjeta:hidden rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)] [&_svg]:size-5 [&_svg]:stroke-[1.8]">
        <Icono />
      </span>
      <div className="flex min-w-0 flex-col max-lg:mt-2.5 max-lg:w-full max-lg:flex-1 max-lg:gap-1 lg:flex-1 lg:leading-[1.35]">
        {/* En celular el título crece (`.d-pcm b{flex:1}`, libre-d.css:556): el aviso o el error baja junto al botón. */}
        <p className="text-[0.9375rem] leading-[1.3] font-medium text-pretty break-words max-lg:flex-1 lg:text-base lg:leading-[1.35]">{que}</p>
        {/* Con error, el error toma el lugar del renglón (D-54), y la falla al publicar también (elección 1 del bloque 9). Con la
            tarjeta angosta (a 1024 con el menú abierto, al texto le quedaban unos 100 px), el renglón y el ícono se quitan; el
            título, el aviso y el error, nunca (`.p9-ang`, p9-inicio.css:45). */}
        {error ? (
          // Llega suave (`p9-sale`, p9-inicio.css:65-67); si vuelve a fallar, se monta de nuevo y el lector lo repite.
          <Aviso id={idError} error>
            {error}
          </Aviso>
        ) : aviso ? (
          // Si llega con el Inicio abierto (falló al publicar), llega suave como el error; si ya estaba al cargar, quieto.
          <Aviso quieto={avisoQuieto}>{aviso}</Aviso>
        ) : (
          <p className="text-[0.875rem] break-words text-muted-ink max-lg:hidden @max-[22rem]/tarjeta:hidden">{renglon}</p>
        )}
      </div>
      <Accion t={t} boton={boton} nombre={`${boton}: ${que}. ${aviso ?? renglon}`} idError={error ? idError : undefined} alFallar={setFallo} alAbrir={alAbrir} alQuitar={alQuitar} />
    </motion.li>
  );
}

type PropsAccion = Pick<PropsTarjeta, 't' | 'alAbrir' | 'alQuitar'> & { boton: string; /** Lo que oye el lector. */ nombre: string; idError?: string; alFallar: (fallo: FalloDeTarjeta | null) => void };

/** El botón de cada tarjeta y lo que hace. Varias dicen «Revisar»: el lector oye además de cuál es, con su renglón. */
function Accion({ t, boton, nombre, idError, alFallar, alAbrir, alQuitar }: PropsAccion) {
  const { view, openReview } = usePublish();
  const liga = (href: string, className?: string) => (
    <Link href={href} aria-label={nombre} className={cn(buttonVariants({ variant: 'outline' }), BOTON, className)}>
      {boton}
    </Link>
  );
  switch (t.tipo) {
    case 'pagos':
      return liga('/panel/por-revisar');
    case 'pasa_lista':
      return liga(hrefDeClase({ id: t.classId, localDate: t.localDate }));
    case 'perfil':
      return liga(`/panel/equipo/solicitudes/${t.id}`);
    case 'publicar':
      // El panel lateral es de computadora y en «Ver como» no se abre; si no, la pantalla de Publicar (como en una solicitud aprobada).
      if (view.readOnly) return liga('/panel/publicar');
      return (
        <>
          <Button variant="outline" aria-label={nombre} aria-haspopup="dialog" onClick={openReview} className={cn(BOTON, 'max-lg:hidden')}>
            {boton}
          </Button>
          {liga('/panel/publicar', 'lg:hidden')}
        </>
      );
    case 'pausa':
    case 'no_se_entero':
      return (
        <Button variant="outline" aria-label={nombre} aria-haspopup="dialog" onClick={() => alAbrir(t)} className={BOTON}>
          {boton}
        </Button>
      );
    case 'su_clase':
      return <YaLoVi avisoIds={t.notificationIds} idError={idError} alFallar={alFallar} alQuitar={alQuitar} boton={boton} nombre={nombre} />;
  }
}

/**
 * «Ya lo vi»: marca leídos los avisos que enseña la tarjeta, sin abrir nada; la campana baja porque la acción vuelve a leer el panel.
 * Si no se guardó (sin red, o en «Ver como»), la tarjeta se queda y dice por qué.
 */
function YaLoVi({ avisoIds, idError, alFallar, alQuitar, boton, nombre }: { avisoIds: string[] } & Pick<PropsAccion, 'boton' | 'nombre' | 'idError' | 'alFallar' | 'alQuitar'>) {
  const [guardando, empezar] = useTransition();
  const tocar = () => {
    alFallar(null); // Fuera de la transición: dos fallos seguidos con el mismo texto se vuelven a anunciar.
    empezar(async () => {
      try {
        const r = await enteradaAction({ avisoIds });
        if (!r.ok) return alFallar({ de: 'servidor', mensaje: r.message });
        if (r.data.hecho) avisarListo('Listo.');
        alQuitar();
      } catch (e) {
        // La acción ya traduce sus errores: si rechaza, no hubo conexión, salvo la sesión vencida (bloque 12).
        await siRedirige(e);
        alFallar({ de: 'red' });
      }
    });
  };
  return (
    <Button variant="outline" loading={guardando} onClick={tocar} aria-label={nombre} aria-describedby={idError} className={BOTON}>
      {boton}
    </Button>
  );
}

/**
 * El aviso o el error dentro de una tarjeta (`.p9-av` y `.p9-er`, p9-inicio.css:38-44): el ícono de aviso de 16 en tierra,
 * 6 hasta la letra, 13 px en peso 500 (14 en computadora), a la izquierda y sin cajas; el aviso en carbón, el error en
 * tierra. En celular va al centro de la tarjeta, con 2 menos arriba y 2 abajo. Llega suave (`p9-sale`, p9-inicio.css:65-67), sin
 * efecto con «reducir movimiento». `quieto`: ya estaba al cargar la página, no llega.
 *
 * Va fuera del contexto de `AnimatePresence`: con `initial={false}`, la tarjeta que ya estaba al cargar le pasa a todo lo de
 * adentro «sin efecto al nacer» para siempre, y el aviso o el error que llegaban después aparecían de golpe.
 */
function Aviso({ id, error = false, quieto = false, children }: { id?: string; error?: boolean; quieto?: boolean; children: React.ReactNode }) {
  const sinMovimiento = useReducedMotion();
  return (
    <PresenceContext.Provider value={null}>
      <motion.p
        id={id}
        role={error ? 'alert' : undefined}
        initial={quieto || sinMovimiento ? false : { opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: CURVA_UI }}
        className={cn(
          'flex items-start gap-1.5 text-left text-[0.8125rem] leading-[1.35] font-medium break-words max-lg:-mt-0.5 max-lg:mb-0.5 max-lg:self-center lg:text-[0.875rem]',
          error ? 'text-em' : 'text-ink',
        )}
      >
        <TriangleAlert aria-hidden className="mt-px size-4 shrink-0 text-em" strokeWidth={1.8} />
        <span className="min-w-0">{children}</span>
      </motion.p>
    </PresenceContext.Provider>
  );
}

/**
 * Al día (`nada`, libre-d.js:165; `.d-nada` y `.d-arco`, libre-d.css:103-106): el arco de arena con su palomita. «Por revisar»
 * la usa vacía con sus textos (DIBUJO-q §4.10: «Nada por revisar»); el Inicio, con «Nada te espera».
 */
export function NadaTeEspera({ titulo, renglon }: { titulo: string; renglon: string }) {
  return (
    <div className="rise flex flex-col items-center gap-1 px-2 pt-4.5 pb-2.5 text-center">
      <Arco icon={<Check />} className="mb-2.5 h-19 w-15 rounded-b-[0.5rem] bg-arena text-ink shadow-none [&_svg]:size-[1.375rem] [&_svg]:stroke-[1.8]" />
      <p className="text-[1.0625rem] font-medium">{titulo}</p>
      <p className="max-w-60 text-[0.875rem] text-balance text-muted-ink">{renglon}</p>
    </div>
  );
}
