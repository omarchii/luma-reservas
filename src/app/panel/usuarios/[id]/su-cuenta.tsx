'use client';

import { CircleCheck, CirclePause, Clock, Eye, Info, Lock, Mail, Pencil, TriangleAlert, UserRound, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { startViewAsAction } from '@/app/panel/ver-como/actions';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { BotonesHoja, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { buttonVariants } from '@/components/ui/button';
import type { ActionResult } from '@/lib/action-result';
import { intentar } from '@/lib/panel/ajustes-comun';
import { NETWORK_ERROR } from '@/lib/messages';
import { cn } from '@/lib/utils';
import { resendInviteAction, setActiveAction, volverAInvitarAction } from '../actions';
import { quitarAvisoDeInvitacion } from '../aviso-invitacion';
import { avisoAlMandar, type Accion, type CuentaVista } from './cuenta';
import { AccionCuenta, BloqueApoyo, ErrorEnLinea, TARJETA } from './piezas';

/** Lo que se abre en una hoja; las demás acciones corren al tocarlas. */
export type Paso = 'datos' | 'puesto' | 'ficha' | 'desactivar' | 'cancelar';
export const idDeAccion = (a: Accion) => `accion-${a}`;

/** Título, segunda línea (en tableta; en celular sale, ELECCIONES-P10) e ícono, como el dibujo (`AC`, p5-v2.js:248-252). */
function textoDeAccion(a: Accion, c: CuentaVista): { titulo: string; detalle?: string; icono: ReactNode } {
  switch (a) {
    case 'reenviar':
      return { titulo: c.invitacion ? 'Volver a mandar la invitación' : 'Mandar la invitación', detalle: c.invitacion ? `Se mandó ${c.invitacion}` : undefined, icono: <Mail /> };
    case 'reactivar':
      return { titulo: 'Volver a activar su cuenta', detalle: 'Entra con su misma contraseña', icono: <CircleCheck /> };
    case 'reinvitar':
      return { titulo: 'Volver a invitarla', detalle: 'Le llega otra invitación para entrar', icono: <Mail /> };
    case 'datos':
      return { titulo: 'Su nombre y su correo', detalle: c.correo, icono: <Pencil /> };
    case 'puesto':
      // El candado, tenga o no puesto (`candado`, hojas-2026-12-11\motor.html:6351-6353).
      return { titulo: 'Su puesto', detalle: c.puesto?.nombre, icono: <Lock /> };
    case 'verComo':
      return { titulo: `Ver el panel como ${c.nombre}`, detalle: 'Solo miras: nada se guarda', icono: <Eye /> };
    case 'ficha':
      return { titulo: 'Su ficha del equipo', detalle: c.ficha ? `La de ${c.ficha.nombre}` : 'No tiene ficha', icono: <UserRound /> };
    case 'desactivar':
      return { titulo: 'Desactivar su cuenta', detalle: 'Deja de entrar; lo que hizo se queda', icono: <CirclePause /> };
    case 'cancelar':
      return { titulo: 'Cancelar la invitación', detalle: c.invitacion ? 'Su enlace deja de servir' : 'Todavía no le llega', icono: <X /> };
  }
}

/**
 * El renglón de la orilla. En la hoja (celular y tableta), cuándo entró, sea cual sea su estado, con punto final: la activa
 * con el reloj, «Entró por última vez: hoy, 7:40 AM.»; la invitada, «Todavía no entra.», y la desactivada, «Entró por última
 * vez: …», con la ⓘ (def\permisos.cjs:120-121; el usuario, 2026-12-11). En la franja de computadora, como antes: cuándo entró
 * la activa o cuándo se mandó la invitación; la desactivada, nada.
 */
function lineaDe(c: CuentaVista, como: 'franja' | 'renglones'): { icono: ReactNode; texto: string } | null {
  const cuando = c.ultimaVez ? `Entró por última vez: ${c.ultimaVez.charAt(0).toLowerCase()}${c.ultimaVez.slice(1)}` : 'Todavía no entra';
  // Sin doble punto si la hora ya trae el suyo («p. m.»).
  if (como === 'renglones') return { icono: c.estado === 'activa' ? <Clock /> : <Info />, texto: cuando.endsWith('.') ? cuando : `${cuando}.` };
  const entro = { icono: <Clock />, texto: cuando };
  if (c.estado === 'activa') return entro;
  if (c.estado === 'desactivada') return null;
  return c.invitacion ? { icono: <Mail />, texto: `La invitación se mandó ${c.invitacion}` } : null;
}

const ES_TU_CUENTA = 'Es tu cuenta. Tu nombre, tu correo y tu contraseña se cambian en Cuenta.';

/**
 * En celular (hasta 599) los renglones son de una línea y de 52, con 4 arriba y abajo: sin la guía gris (el correo y el puesto
 * ya van bajo el título). Así los deja el dibujo del bloque 10 (hojas-2026-12-11\def\permisos.cjs:131, sobre `d-pe`, linea.css:507-511). En
 * tableta, como antes: 64 y su guía.
 */
const RENGLONES_CELULAR = 'max-ventana:[&>button]:min-h-13 max-ventana:[&>button]:py-1 max-ventana:[&>button_em]:hidden';
/**
 * El glifo de cada renglón: el círculo de 40 y el ícono de 20 (`d-ci`, linea.css:432-433), pero los de lucide llenan más su
 * caja que los del dibujo (el lápiz: 19 de 24 contra 15): a 18 se ven del tamaño de `cuenta-dani-c-390`.
 */
const GLIFO_RENGLON = '[&>button>span:first-child_svg]:size-[1.125rem]';

/**
 * «Su cuenta» (D-48): en computadora, una tarjeta con sus acciones en un renglón y, en la orilla, cuándo entró
 * (`b5y-ac`, p5-v2.css:302-316); en celular, sus acciones en renglones. Con error, el error toma el lugar de ese renglón.
 */
export function SuCuenta({ cuenta, acciones, esTuya, como, alAbrir, alOcupar }: {
  cuenta: CuentaVista;
  acciones: Accion[];
  esTuya: boolean;
  como: 'franja' | 'renglones';
  alAbrir: (p: Paso) => void;
  /** Celular: avisa que una acción está corriendo (mandar la invitación, activarla…): mientras, la hoja no lleva ✕ (D-67). */
  alOcupar?: (si: boolean) => void;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [enCurso, setEnCurso] = useState<Accion | null>(null);
  /** ¿Sigue a la vista? No, si ya se salió de la cuenta o, en celular, en «Permisos» o en un paso: ahí el error va en un aviso. */
  const aLaVista = useRef(false);
  useEffect(() => {
    aLaVista.current = true;
    return () => {
      aLaVista.current = false;
    };
  }, []);
  useEffect(() => {
    if (!alOcupar) return;
    alOcupar(enCurso !== null);
    return () => alOcupar(false);
  }, [enCurso, alOcupar]);

  async function correr(a: Accion, accion: () => Promise<ActionResult<unknown>>, listo: string) {
    setError(null);
    setEnCurso(a);
    const r = await intentar(accion);
    if (r?.ok && a === 'verComo') {
      router.replace('/panel');
      router.refresh();
      return; // sigue ocupada hasta que cambie la pantalla
    }
    setEnCurso(null);
    // «No pudimos conectar…» y no «No se pudo guardar…»: mandar la invitación o mirar su panel no guardan nada escrito.
    if (r?.ok) {
      if (a === 'reenviar' || a === 'reinvitar') quitarAvisoDeInvitacion(cuenta.id);
      avisarListo(listo);
    } else if (aLaVista.current) setError(r?.message ?? NETWORK_ERROR);
    else toast.error(`${cuenta.nombre}: ${r?.message ?? NETWORK_ERROR}`);
    router.refresh(); // también si falló: «La volvimos a activar, pero la invitación no salió» ya cambió la cuenta
  }

  function tocar(a: Accion) {
    switch (a) {
      case 'reenviar':
        return void correr(a, () => resendInviteAction(cuenta.id), avisoAlMandar(cuenta, a));
      case 'reinvitar':
        return void correr(a, () => volverAInvitarAction(cuenta.id), avisoAlMandar(cuenta, a));
      case 'reactivar':
        return void correr(a, () => setActiveAction(cuenta.id, true), `Listo. ${cuenta.nombre} puede entrar otra vez.`);
      case 'verComo':
        return void correr(a, () => startViewAsAction(cuenta.id), '');
      default:
        setError(null);
        alAbrir(a);
    }
  }

  const linea = lineaDe(cuenta, como);
  const botones = acciones.map((a) => {
    const t = textoDeAccion(a, cuenta);
    return (
      <AccionCuenta
        key={a}
        id={idDeAccion(a)}
        como={como === 'franja' ? 'franja' : 'renglon'}
        icono={t.icono}
        titulo={t.titulo}
        detalle={t.detalle}
        ocupado={enCurso === a}
        apagado={enCurso !== null && enCurso !== a}
        onClick={() => tocar(a)}
      />
    );
  });

  // En celular y tableta, sin «Cerrar»: la hoja lleva su ✕ arriba (D-67, la hoja solo enseña). La tuya se queda con «Ir a Cuenta».
  if (como === 'renglones') {
    if (esTuya) {
      return (
        <div className="flex flex-col gap-4">
          <BloqueApoyo>
            <Pie icono={<UserRound />}>{ES_TU_CUENTA}</Pie>
          </BloqueApoyo>
          <BotonesHoja
            principal={
              <Link href="/panel/cuenta" className={buttonVariants()}>
                Ir a Cuenta
              </Link>
            }
          />
        </div>
      );
    }
    // Sin puesto (y no desactivada): arriba, el aviso en su tarjeta, con el nombre en negritas, y sin el renglón de cuándo entró
    // (`b5v-bl` con `b1-pie`, def\permisos.cjs:112-117; linea.css:2458-2459).
    const sinPuesto = !cuenta.puesto && !cuenta.esSoporte && cuenta.estado !== 'desactivada';
    return (
      <div className="flex flex-col gap-4">
        {sinPuesto && (
          <BloqueApoyo>
            <Pie icono={<TriangleAlert />}>
              <b className="font-semibold">{`${cuenta.nombre} no tiene puesto.`}</b> No puede hacer nada en el panel hasta que le des uno.
            </Pie>
          </BloqueApoyo>
        )}
        <div className={cn(TARJETA, 'px-5 py-1.5', RENGLONES_CELULAR, GLIFO_RENGLON)}>{botones}</div>
        {/* El único renglón de apoyo: cuándo entró (o «Todavía no entra.»). Con error, el error en su lugar. */}
        {error ? <ErrorEnLinea key={error} className="justify-center">{error}</ErrorEnLinea> : linea && !sinPuesto ? <Pie icono={linea.icono}>{linea.texto}</Pie> : null}
      </div>
    );
  }

  return (
    <section aria-labelledby="su-cuenta-titulo" className={cn(TARJETA, 'p-6')}>
      <div className="@container flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1">
          <h2 id="su-cuenta-titulo" className={EYEBROW_CLASS}>
            Su cuenta
          </h2>
          {error ? (
            <ErrorEnLinea key={error}>{error}</ErrorEnLinea>
          ) : linea && !esTuya ? (
            <p className="inline-flex items-center gap-1.5 text-sm leading-[1.4] text-muted-ink [&>svg]:size-[1.125rem] [&>svg]:shrink-0 [&>svg]:stroke-[1.8]">
              {linea.icono}
              <span>{linea.texto}</span>
            </p>
          ) : null}
        </div>
        {esTuya ? (
          <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
            <div className="[&_p]:justify-start [&_p]:text-left">
              <Pie icono={<UserRound />}>{ES_TU_CUENTA}</Pie>
            </div>
            <Link href="/panel/cuenta" className={buttonVariants()}>
              Ir a Cuenta
            </Link>
          </div>
        ) : (
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${acciones.length}, minmax(0, 1fr))` }}>
            {botones}
          </div>
        )}
      </div>
    </section>
  );
}
