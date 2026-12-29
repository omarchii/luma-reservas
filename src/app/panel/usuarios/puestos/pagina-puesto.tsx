'use client';

import { CircleAlert, Eye, Lock, User } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { FieldMessage } from '@/components/kit/field-message';
import { BotonGuardar, PreguntaAlSalir, enfocarElError, pedirSalir } from '@/components/kit/guardar';
import { PageHead } from '@/components/kit/page-head';
import { Forma } from '@/components/panel/forma';
import { Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { GrupoPermisos, IconoGrupo } from '@/components/panel/puestos/grupo-permisos';
import { CrumbName } from '@/components/shell/breadcrumbs';
import { useTerminarEn } from '@/components/shell/use-regresar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { ActionResult } from '@/lib/action-result';
import { describedBy } from '@/lib/aria-campo';
import { isDesktop } from '@/lib/breakpoints';
import { CURVA_UI } from '@/lib/curva';
import { conDetalle, intentar, loNuevo, textoDeFallo } from '@/lib/panel/ajustes-comun';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { PERMISSION_GROUPS } from '@/lib/permissions/groups';
import { leerPermisos, permisosHref } from '@/lib/puestos/direccion';
import { cuentaDeGrupo, textoDeCuenta } from '@/lib/puestos/grupos';
import { NOMBRE_MAX, limpiarNombre } from '@/lib/puestos/nombres';
import { cn } from '@/lib/utils';
import { crearPuestoAction, guardarPuestoAction, quitarPuestoAction } from './actions';
import { HojaQuitarPuesto } from './hoja-quitar';
import {
  DOS_COLUMNAS_DESDE_REM,
  NOMBRE_NO_SE_CAMBIA,
  NO_SE_PUDO_QUITAR,
  VALE_PARA_DESPUES,
  botonDelPuesto,
  grupoInicial,
  hojaAlQuitar,
  listoAlCrear,
  listoAlGuardar,
  listoAlQuitar,
  mismosPermisos,
  resumenDePartes,
  type GenteDelPuesto,
  type HojaQuitar,
} from './logica';

export type PuestoEnPantalla = { clave: string; nombre: string; deSiempre: boolean; permisos: PermissionKey[]; marca: string };

const lugar = (i: number) => ({ '--i': i }) as CSSProperties;
/** `.d-ci` (libre-d.css:20): 40, marfil, línea fina por dentro. */
const CIRCULO = 'grid size-10 flex-none place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)] [&>svg]:size-5 [&>svg]:stroke-[1.8]';
/** `.d-tj` (libre-d.css:5 y 63; libre-linea.css:8-10): blanca, radio 24, sombra suave. */
const TARJETA = 'rounded-card bg-surface shadow-card';

const CORRE = { duration: 0.22, ease: CURVA_UI };

/** ¿Caben los grupos a la izquierda y sus permisos a la derecha? Mide la página, no la ventana (su menú se abre y se cierra); en tableta, aunque mida casi lo mismo, se abren como en celular. `null` antes de medir (el HTML del servidor). */
function useDosColumnas(ref: RefObject<HTMLElement | null>): boolean | null {
  const [dos, setDos] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      setDos(isDesktop() && el.getBoundingClientRect().width >= DOS_COLUMNAS_DESDE_REM * rem);
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return dos;
}

/**
 * Los desplegables van uno abierto a la vez (p5-cuentas.js:156): al abrir uno se cierra el de arriba y, sin esto, el que se
 * tocó se iría de la pantalla (el iPhone no ancla el desplazamiento). Mientras la página cambia de alto, lo tocado se queda
 * donde estaba; por eso la página lleva `overflow-anchor: none` (que el navegador no lo haga también).
 */
function useSinBrinco(ref: RefObject<HTMLElement | null>): (el: Element | null) => void {
  const ancla = useRef<{ el: Element; top: number; hasta: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const a = ancla.current;
      if (!a || performance.now() > a.hasta) return;
      const movio = a.el.getBoundingClientRect().top - a.top;
      if (Math.abs(movio) >= 1) window.scrollBy({ top: movio, behavior: 'instant' });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return (el) => {
    ancla.current = el ? { el, top: el.getBoundingClientRect().top, hasta: performance.now() + 400 } : null;
  };
}

/**
 * Lo que cambia se nota (D-47): lo nuevo sube 8 px o, la cuenta, da un brinquito (p5-v2.css:224, 226 y 262), en .22 s; al
 * llegar no se mueve. Lo viejo y lo nuevo caben en la misma celda: el que sale no empuja al que entra.
 */
function Cambia({ clave, brinco = false, className, children }: { clave: string | number; brinco?: boolean; className?: string; children: ReactNode }) {
  const quieto = useReducedMotion();
  const Caja = brinco ? 'span' : 'div'; // la cuenta va dentro de un botón
  const Pieza = brinco ? motion.span : motion.div;
  return (
    <Caja className="grid min-w-0">
      <AnimatePresence initial={false}>
        <Pieza
          key={clave}
          initial={quieto ? false : brinco ? { opacity: 0.4, scale: 0.9 } : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: 0 } }}
          transition={CORRE}
          className={cn('min-w-0 [grid-area:1/1]', className)}
        >
          {children}
        </Pieza>
      </AnimatePresence>
    </Caja>
  );
}

/**
 * La página del puesto (spec del panel, parte 1, sección 9; bloque 5, `puesto`, p5-cuentas.js:140-161): un puesto nuevo
 * (`puesto` null) o «con qué empieza» uno que existe. Con lugar, los grupos a la izquierda con «N de M» y los permisos
 * del elegido a la derecha (b3-per b5-pu2); sin lugar, los grupos en desplegables, como en celular (duda nueva:
 * desplegables cuando no caben dos columnas). Al crear, a «Personas» con ese puesto en el filtro; al guardar o quitar,
 * a «Puestos» (decisión 27): `useTerminarEn`, para que ni Atrás ni la ✕ regresen a una página ya guardada o quitada.
 */
export function PaginaPuesto({ puesto, gente, textos }: { puesto: PuestoEnPantalla | null; /** Quién lo tiene al abrir la página: si hay alguien, «Quitar este puesto» ya no pregunta. */ gente?: GenteDelPuesto; textos: { yaNoExiste: string } }) {
  const router = useRouter();
  const terminarEn = useTerminarEn();
  const nuevo = puesto === null;
  const nombreEditable = puesto === null || !puesto.deSiempre;
  const [base, setBase] = useState({ nombre: puesto?.nombre ?? '', permisos: puesto?.permisos ?? [], marca: puesto?.marca ?? '' });
  const [nombre, setNombre] = useState(base.nombre);
  const [prendidos, setPrendidos] = useState<ReadonlySet<PermissionKey>>(() => new Set(base.permisos));
  const [grupo, setGrupo] = useState(() => grupoInicial(PERMISSION_GROUPS, new Set(base.permisos)));
  const [cerrado, setCerrado] = useState(false); // en desplegables, el elegido también se puede cerrar
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorNombre, setErrorNombre] = useState<string | null>(null);
  const [yaNoExiste, setYaNoExiste] = useState(false);
  const [hecho, setHecho] = useState(false);
  const [hoja, setHoja] = useState<HojaQuitar | null>(null);
  const [quitando, setQuitando] = useState(false);
  const [errorQuitar, setErrorQuitar] = useState<string | null>(null);
  const enVuelo = useRef(false);
  // Si se salió mientras guardaba, la respuesta llega a otra pantalla: el «Listo» sale, pero no la regresa ni le quita el foco.
  // Cuenta desde «Salir sin guardar»: la página sigue montada hasta que carga la otra.
  const sigueAqui = useRef(false);
  useEffect(() => {
    sigueAqui.current = true;
    return () => {
      sigueAqui.current = false;
    };
  }, []);
  const formRef = useRef<HTMLFormElement>(null);
  const caja = useRef<HTMLDivElement>(null);
  const dosColumnas = useDosColumnas(caja);
  const anclar = useSinBrinco(caja);

  const cambios = nuevo ? limpiarNombre(nombre) !== '' || prendidos.size > 0 : limpiarNombre(nombre) !== base.nombre || !mismosPermisos(prendidos, base.permisos);
  // El panel se releyó y otra persona cambió el puesto: sin cambios propios, lo nuevo a la vista. Con cambios se quedan, y al
  // guardar sale «Alguien cambió esto mientras lo veías.».
  const [marcaVista, setMarcaVista] = useState(base.marca);
  if (puesto !== null && puesto.marca !== marcaVista && !cambios && !guardando && !quitando) {
    setMarcaVista(puesto.marca);
    ponerLoNuevo(puesto);
  }
  // Lo último que trajo el panel, también si llegó mientras guardaba: si el guardado choca, lo de ahora es más nuevo.
  const marcaDelPanel = useRef(base.marca);
  useEffect(() => {
    marcaDelPanel.current = puesto?.marca ?? '';
  }, [puesto?.marca]);
  const boton = botonDelPuesto({ nuevo, nombreEditable, nombre, prendidos: prendidos.size, cambios });
  const resumen = resumenDePartes(prendidos);
  const elegido = PERMISSION_GROUPS.find((g) => g.id === grupo) ?? PERMISSION_GROUPS[0];
  // «Ya no existe» lo puede decir la hoja de quitar: al cerrarla, la página dice por qué «Guardar» está apagado.
  const aviso = error ?? (yaNoExiste && hoja === null ? textos.yaNoExiste : null);

  function ponerLoNuevo(p: PuestoEnPantalla) {
    setBase({ nombre: p.nombre, permisos: p.permisos, marca: p.marca });
    setNombre(p.nombre);
    setPrendidos(new Set(p.permisos));
  }

  function alCambiar(key: PermissionKey, on: boolean) {
    if (enVuelo.current) return; // ya no iría en lo que se mandó
    setPrendidos((s) => {
      const n = new Set(s);
      if (on) n.add(key);
      else n.delete(key);
      return n;
    });
    if (!yaNoExiste) setError(null);
  }

  /** A «Puestos» o, con `creado`, a «Personas» con ese puesto en el filtro. «Puestos» vuelve como estaba, con el filtro que tenía «Personas» (decisión 21). */
  function terminar(texto: string, creado?: string) {
    setHecho(true); // ya no pregunta al salir
    avisarListo(texto);
    if (!sigueAqui.current) return;
    if (creado) terminarEn(permisosHref({ puesto: creado }));
    else terminarEn(permisosHref({ lado: 'puestos' }), (q) => leerPermisos(q).lado === 'puestos');
  }

  function fallo(r: Extract<ActionResult, { ok: false }> | null) {
    if (!sigueAqui.current) return;
    const ahora = loNuevo<PuestoEnPantalla>(r);
    if (r?.field === 'nombre') setErrorNombre(r.message);
    else {
      if (r?.message === textos.yaNoExiste) setYaNoExiste(true);
      if (ahora) {
        ponerLoNuevo(ahora); // «Alguien cambió esto mientras lo veías.»: con su marca, como todo Ajustes
        setMarcaVista(marcaDelPanel.current); // lo que el panel releyó antes ya es viejo: que no lo tape
      }
      setError(textoDeFallo(r));
    }
    enfocarElError();
  }

  async function alGuardar(e: FormEvent) {
    e.preventDefault();
    if (enVuelo.current || !boton.listo || yaNoExiste) return;
    enVuelo.current = true;
    setGuardando(true);
    setError(null);
    setErrorNombre(null);
    const van = [...prendidos];
    if (puesto === null) {
      const r = await intentar(() => crearPuestoAction({ nombre, permisos: van }));
      if (r?.ok) return terminar(listoAlCrear(r.data.nombre), r.data.clave); // `guardando` se queda mientras cambia de pantalla
      fallo(r);
    } else {
      const r = await intentar(() => guardarPuestoAction({ clave: puesto.clave, nombre: nombreEditable ? nombre : undefined, permisos: van, marca: base.marca }));
      if (r?.ok) return terminar(listoAlGuardar(base.nombre, r.data));
      fallo(r);
    }
    enVuelo.current = false;
    setGuardando(false);
  }

  async function alQuitar() {
    if (puesto === null || quitando) return;
    setQuitando(true);
    setErrorQuitar(null);
    const r = await intentar(() => quitarPuestoAction({ clave: puesto.clave }));
    if (r?.ok) {
      if (r.data.tipo === 'quitado') return terminar(listoAlQuitar(r.data.nombre));
      setHoja(r.data); // alguien entró mientras tanto: la misma hoja cambia (lo frenó la llave del servidor)
    } else {
      if (r?.message === textos.yaNoExiste) setYaNoExiste(true);
      setErrorQuitar(r && conDetalle(r.message) ? r.message : NO_SE_PUDO_QUITAR);
    }
    setQuitando(false);
  }

  function verGente() {
    if (puesto === null) return;
    const ir = () => router.push(permisosHref({ puesto: puesto.clave }));
    setHoja(null);
    if (!pedirSalir(ir)) ir();
  }

  /** Las pestañas de los grupos: arriba y abajo, Inicio y Fin; se eligen al moverse (como la pista). */
  function moverPestana(e: KeyboardEvent<HTMLDivElement>) {
    const i = PERMISSION_GROUPS.findIndex((g) => g.id === elegido.id);
    const ultimo = PERMISSION_GROUPS.length - 1;
    const j = e.key === 'ArrowDown' ? (i === ultimo ? 0 : i + 1) : e.key === 'ArrowUp' ? (i === 0 ? ultimo : i - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? ultimo : null;
    if (j === null) return;
    e.preventDefault();
    const g = PERMISSION_GROUPS[j];
    setGrupo(g.id);
    document.getElementById(`puesto-tab-${g.id}`)?.focus();
  }

  function alAbrir(id: string, abierto: boolean) {
    anclar(caja.current?.querySelector(`[data-grupo="${id}"]`) ?? null);
    setGrupo(id);
    setCerrado(!abierto);
  }

  const tarjetaNombre = nombreEditable ? (
    // `.b5-fm` (p5-linea.css:94) y `.c-cp` (libre-c.css:111): la etiqueta con «N de 24» a la derecha (p5-linea.css:43-44), 6 al campo y 12 al error.
    <section className={cn('rise flex flex-col gap-3 p-5 lg:p-6', TARJETA)} style={lugar(0)}>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2 text-[0.8125rem] leading-[1.4]">
          <label htmlFor="puesto-nombre" className="font-medium">
            ¿Cómo se llama el puesto?
          </label>
          <span id="puesto-nombre-cuenta" className="text-muted-ink">
            {nombre.length} de {NOMBRE_MAX}
          </span>
        </div>
        <Input
          id="puesto-nombre"
          value={nombre}
          readOnly={guardando}
          maxLength={NOMBRE_MAX}
          autoComplete="off"
          placeholder="Por ejemplo: Redes"
          onChange={(e) => {
            setNombre(e.target.value);
            if (errorNombre) setErrorNombre(null);
            if (!yaNoExiste) setError(null);
          }}
          aria-invalid={errorNombre ? true : undefined}
          aria-describedby={describedBy('puesto-nombre-cuenta', errorNombre && 'puesto-nombre-error')}
        />
      </div>
      <FieldMessage id="puesto-nombre-error">{errorNombre}</FieldMessage>
    </section>
  ) : (
    // Los tres de siempre: el nombre con candado (fr5('candado', …), p5-cuentas.js:150; .b3-r, p3-linea.css:44-48).
    <section className={cn('rise px-5 py-2 lg:px-6 lg:py-2.5', TARJETA)} style={lugar(0)}>
      <div className="flex min-h-16 items-center gap-3 py-2">
        <span className={CIRCULO}>
          <Lock aria-hidden />
        </span>
        <span className="flex min-w-0 flex-col gap-px">
          <b className="text-base leading-[1.3] font-medium">{base.nombre}</b>
          <em className="text-[0.875rem] leading-[1.35] text-muted-ink not-italic">{NOMBRE_NO_SE_CAMBIA}</em>
        </span>
      </div>
    </section>
  );

  const grupos =
    dosColumnas === null ? (
      <Forma alto={58} renglones={PERMISSION_GROUPS.length} />
    ) : dosColumnas ? (
      // `.b3-gl` (p3-linea.css:41-42, 247) con un `.b3-g` por grupo (248-252).
      <section className={cn('rise px-6 py-2.5', TARJETA)} style={lugar(1)}>
        <div role="tablist" aria-orientation="vertical" aria-label="Los grupos de permisos" className="flex flex-col" onKeyDown={moverPestana}>
          {PERMISSION_GROUPS.map((g) => {
            const cuenta = cuentaDeGrupo(g, prendidos);
            const on = g.id === elegido.id;
            return (
              <button
                key={g.id}
                type="button"
                role="tab"
                id={`puesto-tab-${g.id}`}
                aria-selected={on}
                aria-controls="puesto-panel"
                tabIndex={on ? 0 : -1}
                onClick={() => {
                  setGrupo(g.id);
                  setCerrado(false);
                }}
                className={cn(
                  'relative -mx-2.5 grid min-h-[3.625rem] w-[calc(100%+1.25rem)] grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-2.5 rounded-[1rem] px-2.5 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--em)',
                  !on && 'lg:hover:[&_b]:text-em',
                )}
              >
                {on ? <motion.span layoutId="puesto-grupo-elegido" aria-hidden className="absolute inset-0 rounded-[1rem] bg-arena" transition={CORRE} /> : null}
                <IconoGrupo id={g.id} className="relative" />
                <b className="relative text-[0.9375rem] font-medium">{g.title}</b>
                <span className="relative text-[0.8125rem] whitespace-nowrap text-muted-ink">
                  <Cambia clave={cuenta.prendidos} brinco>
                    {textoDeCuenta(cuenta)}
                  </Cambia>
                </span>
              </button>
            );
          })}
        </div>
      </section>
    ) : (
      <div className="flex flex-col gap-4">
        {PERMISSION_GROUPS.map((g, i) => (
          <div key={g.id} className="rise" style={lugar(1 + i)}>
            <GrupoPermisos grupo={g} prendidos={prendidos} alCambiar={alCambiar} como="desplegable" abierto={!cerrado && g.id === elegido.id} alAbrir={(abierto) => alAbrir(g.id, abierto)} />
          </div>
        ))}
      </div>
    );

  return (
    <MotionConfig reducedMotion="user">
      {nuevo ? null : <CrumbName name={base.nombre} />}
      <div ref={caja} className="flex flex-col gap-6 [overflow-anchor:none]">
        {/* Un nombre de 24 letras sin espacios se parte antes que salirse. */}
        <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title={nuevo ? 'Puesto nuevo' : base.nombre} className="rise [&_h1]:wrap-anywhere" />
        <form ref={formRef} onSubmit={alGuardar} noValidate className={cn('grid items-start gap-x-5 gap-y-4', dosColumnas ? 'grid-cols-[22.5rem_minmax(0,1fr)] grid-rows-[auto_1fr]' : 'grid-cols-[minmax(0,1fr)]')}>
          <div className="flex min-w-0 flex-col gap-4">
            {tarjetaNombre}
            {grupos}
          </div>
          {/* Los permisos van aquí para el teclado (después de sus grupos y antes del botón); a la vista, a la derecha y a lo
              largo de las dos filas: la de abajo es de 1fr para que unos permisos muy altos no separen lo de la izquierda. */}
          {dosColumnas ? (
            <div id="puesto-panel" role="tabpanel" aria-labelledby={`puesto-tab-${elegido.id}`} className="rise min-w-0 [grid-area:1/2/3/3]" style={lugar(1)}>
              {/* `lista`: sin «N de M», que ya lo dice la izquierda (p5-cuentas.js:156). */}
              <Cambia clave={elegido.id}>
                <GrupoPermisos grupo={elegido} prendidos={prendidos} alCambiar={alCambiar} como="lista" />
              </Cambia>
            </div>
          ) : null}
          <div className="flex min-w-0 flex-col gap-4">
            {/* «Va a ver N partes del panel» (.b5-rs, p5-linea.css:251-254). */}
            <section aria-live="polite" className={cn('rise flex items-center gap-3.5 p-5 lg:p-6', TARJETA)} style={lugar(2)}>
              <span className={CIRCULO}>
                <Eye aria-hidden />
              </span>
              <Cambia clave={resumen.titulo + (resumen.detalle ?? '')} className="flex flex-col gap-0.5">
                <b className="text-base leading-[1.4] font-semibold">{resumen.titulo}</b>
                {resumen.detalle ? <span className="text-[0.875rem] leading-[1.4] text-muted-ink">{resumen.detalle}</span> : null}
              </Cambia>
            </section>
            {/* El error va solo (D-54): en el lugar de «Vale para quien invites después…» (en un puesto nuevo, en ese mismo lugar). */}
            {aviso ? (
              <p key={aviso} role="alert" {...(boton.listo && !yaNoExiste ? {} : { tabIndex: -1, 'data-savebar-focus': '' })} className="mece outline-none flex items-start justify-center gap-2 self-center text-center text-[0.875rem] leading-[1.35] font-medium text-em">
                <CircleAlert className="size-5 shrink-0" strokeWidth={1.8} aria-hidden />
                <span>{aviso}</span>
              </p>
            ) : nuevo || errorNombre ? null : (
              // En dos renglones, a la izquierda (p5-linea.css:19).
              <Pie icono={<User aria-hidden />}>
                <span className="block text-left">{VALE_PARA_DESPUES}</span>
              </Pie>
            )}
            <BotonGuardar cambios={boton.listo} guardando={guardando} apagado={yaNoExiste} texto={boton.texto} sinCambios={boton.apagado} />
            {puesto !== null && !puesto.deSiempre && !yaNoExiste ? (
              <Button
                type="button"
                variant="link"
                disabled={guardando}
                className="self-center text-irreversible not-disabled:not-aria-busy:hover:text-irreversible"
                onClick={() => {
                  setErrorQuitar(null);
                  setHoja(hojaAlQuitar(base.nombre, gente));
                }}
              >
                Quitar este puesto
              </Button>
            ) : null}
          </div>
        </form>
      </div>
      <PreguntaAlSalir
        cambios={cambios && !hecho}
        form={formRef}
        alSalir={() => {
          sigueAqui.current = false;
        }}
      />
      {puesto !== null && !puesto.deSiempre ? (
        <HojaQuitarPuesto
          hoja={hoja}
          quitando={quitando}
          error={errorQuitar}
          puedeQuitar={!yaNoExiste}
          alCerrar={() => {
            // Quién lo tiene se leyó al abrir la página: mientras tanto la pudieron pasar a otro puesto.
            if (hoja?.tipo === 'tieneGente') router.refresh();
            setHoja(null);
          }}
          alQuitar={alQuitar}
          alVerGente={verGente}
        />
      ) : null}
    </MotionConfig>
  );
}
