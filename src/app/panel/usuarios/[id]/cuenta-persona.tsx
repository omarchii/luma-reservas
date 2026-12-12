'use client';

import { CirclePause, Mail, UserRound } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Avatar } from '@/components/kit/avatar';
import { Entra } from '@/components/kit/entra';
import { PageHead, TITULO_PAGINA } from '@/components/kit/page-head';
import { Pista } from '@/components/kit/pista';
import { BotonesHoja, HojaD33 } from '@/components/panel/hoja-d33';
import { useRegresar } from '@/components/shell/use-regresar';
import { Button } from '@/components/ui/button';
import { SIN_PUESTO_NOMBRE, SOPORTE_NOMBRE } from '@/lib/puestos/nombres';
import { useDesktop } from '@/lib/use-desktop';
import { cn } from '@/lib/utils';
import { accionesDe, type CuentaVista, type OpcionPuesto } from './cuenta';
import { claseDeVentanaSuPuesto, PasoSuPuesto } from './hoja-su-puesto';
import { PasoAbierto, PasoCancelar, PasoDatos, PasoDesactivar, PasoFicha, RUEDA_SOLO_LA_LISTA_FICHA, SIN_ICONO_FICHA } from './hojas-cuenta';
import { EstadoCuenta } from '../estado-cuenta';
import { listaAntesDe, marcarDetras, seVeLaHoja } from '../lista-detras';
import { textoDeInvitada, type FilaPersona, type PuestoEnPermisos } from '../personas';
import { VistaPermisos } from '../users-view';
import { TARJETA } from './piezas';
import { idDeAccion, SuCuenta, type Paso } from './su-cuenta';
import { CabezaPermisos, SusPermisos } from './sus-permisos';
import { usePermisos } from './usar-permisos';

type Props = {
  cuenta: CuentaVista;
  puestos: OpcionPuesto[];
  fichas: { id: string; nombre: string; fotoUrl?: string | null }[];
  solicitudAbierta: boolean;
  puedeCambiarCorreo: boolean;
  esTuya: boolean;
  puedeVerComo: boolean;
  /** La lista de Permisos, para lo que se ve detrás de la hoja en celular; null si no se pudo leer. */
  lista: { filas: FilaPersona[]; puestos: PuestoEnPermisos[] } | null;
};

/** Bajo su nombre: su puesto o, si no está activa, su estado (`sub`, p5-v2.js:231). */
function queEs(c: CuentaVista): string {
  return c.estado === 'invitada' ? textoDeInvitada(c.invitacion !== null)
    : c.estado === 'desactivada' ? 'Cuenta desactivada'
    : c.esSoporte ? SOPORTE_NOMBRE
    : (c.puesto?.nombre ?? SIN_PUESTO_NOMBRE);
}

function bajoSuNombre(c: CuentaVista): string {
  return `${queEs(c)} · ${c.correo}`;
}

/**
 * Bajo su nombre, en la hoja: «Invitación enviada · correo» en un renglón; si no cabe, el correo baja entero al segundo y
 * sin el «·» (decidido por el usuario el 2026-12-11: el punto quedaba colgando al final del primero). Se mide el renglón
 * entero sin partir (invisible) contra el ancho que hay, así quitar el punto no lo hace caber de nuevo y no brinca.
 */
function BajoSuNombre({ cuenta }: { cuenta: CuentaVista }) {
  const caja = useRef<HTMLSpanElement>(null);
  const entero = useRef<HTMLSpanElement>(null);
  const [partido, setPartido] = useState(false);
  useLayoutEffect(() => {
    const c = caja.current;
    const e = entero.current;
    if (!c || !e) return;
    const medir = () => setPartido(e.offsetWidth > c.clientWidth);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(c);
    return () => ro.disconnect();
  }, [cuenta]);
  return (
    <span ref={caja} className="relative block wrap-anywhere">
      {/* El texto va en `::before` (no en el DOM): así no se lee dos veces ni lo encuentra quien busque el texto. */}
      <span
        ref={entero}
        aria-hidden
        data-texto={bajoSuNombre(cuenta)}
        className="pointer-events-none invisible absolute top-0 left-0 whitespace-nowrap before:content-[attr(data-texto)]"
      />
      {partido ? (
        <>
          {queEs(cuenta)}
          <br />
          {cuenta.correo}
        </>
      ) : (
        bajoSuNombre(cuenta)
      )}
    </span>
  );
}

/**
 * Sin puesto no puede hacer nada: la tarjeta y lo que sí se puede (spec, «Sin puesto»; `b7-vac`, p7-puesto.css:38-41, con los
 * textos de `b5-sp`, p5-cuentas.js:65). Su nombre y su correo también se cambian desde aquí (cierre de la fase 0).
 */
function SinPuesto({ nombre, alAbrir }: { nombre: string; alAbrir: (p: Paso) => void }) {
  return (
    <section aria-labelledby="sin-puesto-titulo" className={cn(TARJETA, 'flex flex-col items-center gap-3.5 px-5 py-9 text-center')}>
      <span aria-hidden className="grid size-[3.25rem] place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)]">
        <UserRound className="size-5" strokeWidth={1.8} />
      </span>
      <h2 id="sin-puesto-titulo" className="text-xl leading-[1.25] text-balance">
        {`${nombre} no tiene puesto`}
      </h2>
      <p className="text-[0.9375rem] leading-[1.4] text-balance text-muted-ink">No puede hacer nada en el panel hasta que le des uno.</p>
      <div className="mt-1.5 w-full">
        <BotonesHoja
          principal={
            <Button id={idDeAccion('puesto')} onClick={() => alAbrir('puesto')}>
              Su puesto
            </Button>
          }
          secundario={
            <Button id={idDeAccion('datos')} variant="secondary" onClick={() => alAbrir('datos')}>
              Su nombre y su correo
            </Button>
          }
        />
      </div>
    </section>
  );
}

/** Con la letra «Más grande», en celular, sale el ícono de arriba para que «Su cuenta» quepa sin rodar (def\permisos.cjs:133-134). */
const SIN_ICONO_MAS_GRANDE = 'max-ventana:[[data-letra=mas-grande]_&]:[&_[data-icono]]:hidden';
/**
 * La pista y lo de arriba de los permisos, fijos mientras rueda la lista (`U.rueda('.b5v-pg')`, def\permisos.cjs:132): con el
 * fondo de la hoja, de orilla a orilla (su relleno: 24, o 32 en ventana) y tapando también el aire de abajo.
 */
const FIJA_ARRIBA = 'sticky top-0 z-10 -mx-6 -mt-1 -mb-4 bg-background px-6 pt-1 pb-4 ventana:-mx-8 ventana:px-8';
/**
 * Y abajo, ya sin «Cerrar» (D-67), la lista se corta 28 antes de la orilla: el relleno de abajo de la ventana (32/32/28,
 * hojas-2026-12-11\tableta.css:2) y de la hoja (`pb-7`). Ese relleno lo hace aquí una franja con el fondo de la hoja, fija
 * abajo mientras rueda y, al final, en su lugar (sin el espacio entre piezas: `-mt-4`). Por eso, en Permisos, lo que rueda
 * va sin su `pb-7` (`SIN_RELLENO_ABAJO`): con él, la franja se pegaba 28 más arriba (el `sticky` cuenta el relleno) y la
 * lista asomaba debajo; y sin rodar, quedaban 56.
 */
// En ventana lleva el radio de la ventana (24): llega hasta la orilla y, cuadrada, tapaba sus esquinas de abajo.
const FIJA_ABAJO = 'sticky bottom-0 z-10 -mx-6 -mt-4 h-7 shrink-0 bg-background ventana:-mx-8 ventana:rounded-b-[1.5rem]';
const SIN_RELLENO_ABAJO = '[&_[data-desplaza]]:pb-0';

/** Permisos detrás de la hoja, con su filtro y su altura de cuando se tocó a esta persona; si no se llegó de ahí, desde arriba. */
function PermisosDetras({ id, filas, puestos }: { id: string } & NonNullable<Props['lista']>) {
  const [antes] = useState(() => listaAntesDe(id));
  const { busqueda, alto } = antes ?? { busqueda: '', alto: 0 };
  useLayoutEffect(() => {
    if (window.scrollY !== alto) window.scrollTo(0, alto); // al recargar; al tocarla, ya está ahí
  }, [alto]);
  useLayoutEffect(() => seVeLaHoja(antes), [antes]);
  useLayoutEffect(() => marcarDetras({ filas, puestos, busqueda, alto }), [filas, puestos, busqueda, alto]);
  return (
    <div aria-hidden inert>
      <VistaPermisos filas={filas} puestos={puestos} detras={busqueda} />
    </div>
  );
}

/**
 * La cuenta de una persona (bloque 5, `persona`; D-48). En computadora, una página: quién es, «Su cuenta» y lo que puede
 * hacer. En celular, una hoja encima de Permisos con la pista «Su cuenta» | «Permisos · N»; al cerrarla, regresa a Permisos.
 * Lo que pregunta o edita (`Paso`) abre su hoja en computadora y, en celular, cambia la misma hoja: cerrarla regresa a la persona.
 */
export function CuentaPersona({ cuenta, puestos, fichas, solicitudAbierta, puedeCambiarCorreo, esTuya, puedeVerComo, lista }: Props) {
  const pc = useDesktop();
  const regresarse = useRegresar();
  const permisos = usePermisos(cuenta, esTuya);
  const [paso, setPaso] = useState<Paso | null>(null);
  /** El último que se abrió: en computadora su hoja sigue puesta mientras se va. `vez`: al volver a abrirlo, empieza de cero. */
  const [ultimo, setUltimo] = useState<{ paso: Paso; vez: number } | null>(null);
  const [lado, setLado] = useState<'cuenta' | 'permisos'>('cuenta');
  /** Lo que pinta un paso mientras se va: la cuenta de antes de guardar, para que su título no cambie en el camino. */
  const [alIrse, setAlIrse] = useState<CuentaVista | null>(null);
  /** Celular: la hoja ya va bajando, de regreso a Permisos. */
  const [saliendo, setSaliendo] = useState(false);
  /** Celular: una acción de «Su cuenta» está corriendo (mandar la invitación, activarla…): mientras, sin ✕ (D-67). */
  const [ocupada, setOcupada] = useState(false);
  /** Un paso está guardando: mientras, ni la ✕ ni arrastrarla la cierran (si falla, el error se ve). */
  const guardando = useRef(false);
  const alGuardar = (si: boolean) => {
    guardando.current = si;
  };
  const cerrar = () => {
    if (guardando.current) return;
    setAlIrse(cuenta);
    setPaso(null);
  };
  const salir = () => {
    setSaliendo(true);
    regresarse();
  };
  const abrir = (p: Paso) => {
    setAlIrse(null);
    setPaso(p);
    setUltimo((u) => ({ paso: p, vez: (u?.vez ?? 0) + 1 }));
  };

  // El foco, en celular (los pasos cambian la misma hoja): al abrir uno, en su título; al cerrarlo, en la acción que lo abrió.
  const antes = useRef<Paso | null>(null);
  useEffect(() => {
    const abierto = antes.current;
    antes.current = paso;
    if (pc !== false || abierto === paso) return;
    const a = paso ? document.querySelector<HTMLElement>('[role="dialog"] h2') : abierto && document.getElementById(idDeAccion(abierto));
    if (a) a.focus();
  }, [paso, pc]);

  // Al activarla, desactivarla o volver a invitarla, el botón que se tocó ya no está: el foco sigue en «Su cuenta».
  const deEstado = `${cuenta.estado}${cuenta.puesto ? '' : ' sin puesto'}`;
  const estadoAntes = useRef(deEstado);
  useEffect(() => {
    if (estadoAntes.current === deEstado) return;
    estadoAntes.current = deEstado;
    const t = setTimeout(() => {
      const a = document.activeElement;
      // En celular, al irse el botón, el foco cae en la hoja misma: también se perdió.
      if (a && a !== document.body && !a.matches('[role="dialog"]')) return;
      document.querySelector<HTMLElement>('[id^="accion-"]')?.focus();
    }, 400); // lo que tarda en irse la hoja que preguntó
    return () => clearTimeout(t);
  }, [deEstado]);

  // Desactivada, aunque no tenga puesto, es como las demás desactivadas: solo volver a activarla (el usuario, 2026-12-11).
  const sinPuesto = !cuenta.puesto && !cuenta.esSoporte && cuenta.estado !== 'desactivada';
  const base = { cuenta: alIrse ?? cuenta, pc: pc === true, alCerrar: cerrar, alGuardar };
  const vistaDe = (p: Paso | null) =>
    p === 'datos' ? <PasoDatos {...base} puedeCambiarCorreo={puedeCambiarCorreo} />
    : p === 'ficha' ? <PasoFicha {...base} fichas={fichas} solicitudAbierta={solicitudAbierta} />
    : p === 'desactivar' ? <PasoDesactivar {...base} />
    : p === 'cancelar' ? <PasoCancelar {...base} />
    : p === 'puesto' ? (
      <PasoSuPuesto persona={base.cuenta.nombre} puestoDeHoy={base.cuenta.puesto?.clave ?? null} puestos={puestos} pc={pc === true} alCerrar={cerrar} alGuardar={alGuardar} guardar={permisos.cambiarPuesto} />
    ) : null;

  const propsCuenta = { cuenta, acciones: accionesDe(cuenta, { esTuya, puedeVerComo }), esTuya, alAbrir: abrir };

  if (pc === false) {
    const { estado } = cuenta;
    return (
      <>
        {/* Detrás de la hoja, Permisos como se dejó: a donde regresa al cerrarla. Solo se mira. */}
        {lista ? (
          <PermisosDetras id={cuenta.id} {...lista} />
        ) : (
          <div aria-hidden inert>
            <PageHead eyebrow="Ajustes" title="Quién entra al panel" />
          </div>
        )}
        <HojaD33
          open={!saliendo}
          onOpenChange={(o) => {
            if (o) return;
            // Con un paso abierto, también arrastrándola, regresa a la persona (la hoja vuelve sola a su lugar: `Sheet`).
            if (paso) cerrar();
            else salir();
          }}
          // La persona arriba, tenga o no puesto; la invitada, el sobre; la desactivada, la pausa (hojas-2026-12-11\motor.html:6384).
          // La del dibujo (`user`, motor.html:3249: cabeza y hombros en arco) es `UserRound`, no `User` (hombros rectos).
          icono={estado === 'invitada' ? <Mail /> : estado === 'desactivada' ? <CirclePause /> : <UserRound />}
          titulo={cuenta.nombre}
          bajoTitulo={<BajoSuNombre cuenta={cuenta} />}
          botones={null}
          // La cuenta solo enseña: ✕ arriba y sin «Cerrar» abajo (D-67); cerrarla regresa a Permisos, como «Cerrar». Un paso
          // abierto trae su «No, …» (sin ✕), y mientras guarda no hay ni ✕ ni salida.
          sinSalida={paso === null && !ocupada}
          // En tableta, la cuenta y sus pasos miden 500, el de `HojaD33` (`.b1-h`, tableta.css:6, gana sobre el 560 de `.b5v-per`,
          // tableta.css:13: más clases), salvo su puesto con más de cuatro, 560 (ELECCIONES-P10; def\permisos.cjs:50).
          className={cn(
            paso === 'puesto' ? claseDeVentanaSuPuesto(puestos.length) : undefined,
            paso === null && lado === 'cuenta' && SIN_ICONO_MAS_GRANDE,
            paso === 'ficha' && cn(SIN_ICONO_FICHA, RUEDA_SOLO_LA_LISTA_FICHA),
            paso === null && lado === 'permisos' && SIN_RELLENO_ABAJO,
          )}
        >
          {vistaDe(paso) ?? (
            // Sin puesto, también con la pista: «Su cuenta» trae el aviso y sus dos renglones (`SuCuenta`) y «Permisos · 0», sus
            // permisos apagados y solo para leer (def\permisos.cjs:112-118).
            <div className="flex flex-col gap-4">
              {/* Siempre en este envoltorio (aunque solo se fije en Permisos): así la pista no se vuelve a montar al cambiar. */}
              <div className={cn('flex flex-col gap-4', lado === 'permisos' && FIJA_ARRIBA)}>
                <Pista
                  label="Qué ver"
                  value={lado}
                  onChange={setLado}
                  options={[
                    { value: 'cuenta', label: 'Su cuenta' },
                    { value: 'permisos', label: `Permisos · ${permisos.prendidos.size}` },
                  ]}
                />
                {lado === 'permisos' && <CabezaPermisos cuenta={cuenta} permisos={permisos} />}
              </div>
              {lado === 'cuenta' ? (
                <SuCuenta {...propsCuenta} como="renglones" alOcupar={setOcupada} />
              ) : (
                <>
                  <SusPermisos cuenta={cuenta} esTuya={esTuya} como="desplegable" permisos={permisos} />
                  <div aria-hidden className={FIJA_ABAJO} />
                </>
              )}
            </div>
          )}
        </HojaD33>
      </>
    );
  }

  return (
    // Antes de saber el ancho (`null`) ya viene pintada, sin verse en celular: ahí todo va en la hoja. No con `hidden`: la
    // entrada (`.rise`) de adentro se repetiría cada vez que vuelve a pintarse.
    <div className={cn('flex flex-col gap-6', pc === null && 'max-lg:invisible max-lg:h-0 max-lg:overflow-hidden')}>
      <header>
        <h1 className={cn(TITULO_PAGINA, 'flex items-center gap-3.5')}>
          <Avatar name={cuenta.nombre} src={cuenta.fotoUrl} className="size-12 font-sans text-xl leading-none font-medium tracking-normal" />
          <span className="min-w-0 text-balance wrap-anywhere">{cuenta.nombre}</span>
        </h1>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3.5 gap-y-0.5">
          <p className="min-w-0 text-base leading-[1.45] wrap-anywhere text-muted-ink">{bajoSuNombre(cuenta)}</p>
          <EstadoCuenta estado={cuenta.estado} invitacionMandada={cuenta.invitacion !== null} className="self-auto leading-[1.4]" />
        </div>
      </header>
      <Entra i={1} className="mt-3.5">
        {sinPuesto ? <SinPuesto nombre={cuenta.nombre} alAbrir={abrir} /> : <SuCuenta {...propsCuenta} como="franja" />}
      </Entra>
      {!sinPuesto && (
        <Entra i={2} className="mt-4">
          <SusPermisos cuenta={cuenta} esTuya={esTuya} como="tarjeta" permisos={permisos} />
        </Entra>
      )}
      {ultimo && (
        <PasoAbierto key={ultimo.vez} value={paso !== null}>
          {vistaDe(ultimo.paso)}
        </PasoAbierto>
      )}
    </div>
  );
}
