'use client';

import { Cake, Heart, Mail, Phone, Smartphone, User, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { AvisoListo, type Aviso } from '@/components/alumna/aviso-listo';
import { BorrarSalud } from '@/components/alumna/cuenta/borrar-salud';
import { CuentaCabeza } from '@/components/alumna/cuenta/cabeza';
import { GIRO } from '@/components/alumna/cuenta/contrasena';
import { TuSaludForm } from '@/components/alumna/cuenta/tu-salud';
import { ET } from '@/components/alumna/et';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { EN_WHATSAPP } from '@/components/alumna/se-abre';
import { aTextLink } from '@/components/alumna/text-link';
import { Spinner } from '@/components/publish/spinner';
import { ENVIANDO_CODIGO } from '@/lib/alumna/contrasena-textos';
import { useDesktop } from '@/lib/use-desktop';
import { CORREO_LISTO, DATOS, SALUD_TEXTOS, correoListoPc, type DatoId, type MisDatos, type SaludVista } from '@/lib/alumna/mis-datos';
import { cn } from '@/lib/utils';
import { hayQueAbrirSalud, soltarAbrirSalud } from './abrir-salud';

/**
 * La ventana de Tu salud en computadora (bloque 14, F1): sin aire propio, sin espacio entre piezas y sin rodar entera; la
 * cabeza, lo de en medio y el pie llevan su aire (`TuSaludForm`). En tableta no se abre (Tu salud es página). Los espacios
 * van en px (`--spacing` de 4 px, como `.web-scope`): con la letra al 150 % solo crecen los textos (bloque 14, F2).
 */
const VENTANA_SALUD = 'lg:gap-0 lg:overflow-hidden lg:p-0 lg:[--spacing:4px]';
import { CerrarTodos } from './cerrar-todos';
import { HojaCorreo, pedirCodigoDeHoy, type InicioDeHoy } from './hoja-correo';
import { HojaDato } from './hoja-dato';

/** `.tj`: blanca, radio 24, la sombra tierra y su línea de 1 px transparente. */
const CARD = 'rounded-[24px] border border-transparent bg-(--a-card) shadow-(--a-card-shadow)';
/** `.lnk` del dibujo: sin línea; en computadora sale al pasar el cursor (`sub-pasa`). */
const LIGA = aTextLink;

/** El correo se parte antes de la arroba (`<wbr>` de `datosArm`; «se parte antes de la arroba» en mas-2f.css). */
function correoPartible(correo: string): ReactNode {
  const i = correo.lastIndexOf('@');
  return i > 0 ? (
    <>
      {correo.slice(0, i)}
      <wbr />
      {correo.slice(i)}
    </>
  ) : (
    correo
  );
}

/**
 * Un renglón (`.f2-fl`): ícono en círculo marfil, etiqueta chica, el dato y «Cambiar» (o la `liga` que lleve, con su nombre
 * para el lector en `ligaLabel`). En celular 10 px entre piezas, círculo de 36 y el dato de 16 px; en computadora 12, 40 y 17.
 */
function Renglon({
  icon: Icon,
  etiqueta,
  valor,
  onCambiar,
  liga = 'Cambiar',
  ligaLabel,
  enviando = false,
}: {
  icon: LucideIcon;
  etiqueta: string;
  valor: ReactNode;
  onCambiar: () => void;
  liga?: string;
  ligaLabel?: string;
  enviando?: boolean;
}) {
  const cambiar = (
    <button type="button" aria-label={ligaLabel ?? `Cambiar ${etiqueta.toLowerCase()}`} onClick={onCambiar} disabled={enviando || undefined} tabIndex={enviando ? -1 : undefined} className={cn(LIGA, enviando && 'invisible')}>
      <span>{liga}</span>
    </button>
  );
  return (
    <div aria-busy={enviando || undefined} className={cn('flex min-h-[68px] items-center gap-2.5 py-2.5 lg:gap-3 [&+&]:border-t [&+&]:border-(--a-hair)', enviando && 'cursor-default')}>
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-background text-ink lg:size-10">
        <Icon className="size-[18px]" strokeWidth={1.6} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        {/* Caso 15 (`gk15-envia`): mientras sale el código al correo de hoy, «Enviando tu código…» en lugar de la etiqueta. */}
        {enviando ? (
          <span role="status" className="text-sm leading-[1.45] text-(--a-txt2)">
            {ENVIANDO_CODIGO}
          </span>
        ) : (
          <span className="text-sm leading-[1.45] text-(--a-txt2)">{etiqueta}</span>
        )}
        <b className="text-base leading-normal font-medium [overflow-wrap:break-word] lg:text-[17px] lg:[overflow-wrap:anywhere]">{valor}</b>
      </span>
      {enviando ? (
        // `.gk15-env`: «Cambiar» sigue ocupando su caja, sin verse y sin foco, y el giro de 18 va en ella, a la derecha y al
        // centro de su alto. Así el renglón no cambia de alto ni el correo de renglón.
        <span aria-hidden className="relative flex flex-none">
          {cambiar}
          <Spinner className={cn(GIRO, 'absolute top-1/2 right-0 -mt-[9px]')} />
        </span>
      ) : (
        cambiar
      )}
    </div>
  );
}

/**
 * Mis datos (pantalla A): sus datos con «Cambiar», Tu salud, cerrar en todos y cómo borrar su cuenta. En computadora,
 * Tu salud es una ventana sobre esta página (pantalla C); en celular, su liga lleva a /cuenta/salud.
 */
export function MisDatosVista({ datos, salud, pideCodigo = false }: { datos: MisDatos; salud: SaludVista; pideCodigo?: boolean }) {
  const router = useRouter();
  const [dato, setDato] = useState<DatoId | null>(null);
  const [correo, setCorreo] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  // `largo`: el aviso de computadora que llega hasta las migas («Cuenta · Mis datos»); mientras está, se apagan (abajo).
  const [largo, setLargo] = useState(false);
  const avisar = (texto: string, esLargo = false) => {
    setLargo(esLargo);
    setAviso({ texto, n: Date.now() });
  };
  // Caso 15: la sesión entró con contraseña; «Cambiar» el correo pide antes un código al de hoy. Probado una vez, vale toda la
  // sesión (`probado`, sin esperar a que se vuelva a leer la página).
  const [probado, setProbado] = useState(false);
  const [enviandoCorreo, setEnviandoCorreo] = useState(false);
  const [deHoy, setDeHoy] = useState<InicioDeHoy | null>(null);
  async function cambiarCorreo() {
    if (enviandoCorreo || correo) return;
    setAviso(null);
    if (!pideCodigo || probado) {
      setDeHoy(null);
      setCorreo(true);
      return;
    }
    // Como el renglón «Contraseña» de Tu cuenta: el renglón dice «Enviando tu código…» y, salga o no, se abre la hoja.
    setEnviandoCorreo(true);
    const r = await pedirCodigoDeHoy();
    setEnviandoCorreo(false);
    // Ya lo probó en otra pestaña (no se mandó nada): directo a «Tu correo nuevo».
    if (r.ok && !r.data.pedido) setProbado(true);
    setDeHoy(r.ok ? (r.data.pedido ? 'enviado' : null) : { falla: r.message });
    setCorreo(true);
  }
  // Al abrir otra hoja (cambiar un dato, el correo, Tu salud o la pregunta de borrar) se quita el «Listo» de antes: si
  // lo que sigue falla, no se queda arriba diciendo que todo salió bien (caso 28 de Fable, 2026-12-05).
  const abrirDato = (d: DatoId) => {
    setAviso(null);
    setDato(d);
  };
  const desktop = useDesktop();
  // Tu salud en computadora: la ventana sobre esta página (abierta de entrada si se llegó por /cuenta/salud). Lo que
  // enseña se guarda al abrirla, con un número que sube cada vez: no cambia mientras se va (aunque ya llegó lo leído
  // de nuevo) y cada vez empieza limpia. El número no lleva nada de su salud (M3).
  const [saludAbierta, setSaludAbierta] = useState(hayQueAbrirSalud);
  const [ventana, setVentana] = useState(() => ({ n: 0, salud }));
  const [borrar, setBorrar] = useState(false);
  // Ya borrado, la ventana no vuelve: el foco va a la liga de Tu salud («Llenarlo»), lo que queda a la vista.
  const ligaSalud = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    soltarAbrirSalud();
  }, []);
  // Al guardar o borrar su salud, Mis datos se vuelve a leer. Si abre Tu salud antes de que llegue lo leído (en un aparato
  // lento tarda), la ventana guardaría lo de antes: tras guardar saldría vacía, y tras borrar, con lo borrado. Mientras
  // se lee, abrir espera y la ventana sale en cuanto llega, con lo nuevo (lo destapó la CI el 2026-12-09).
  const [leyendo, leer] = useTransition();
  const releer = () => leer(() => router.refresh());
  const [abrirAlLlegar, setAbrirAlLlegar] = useState(false);
  // Ya llegó lo leído y pidió abrir mientras tanto: se abre ahora, con lo nuevo (se ajusta al pintar, sin efecto).
  if (abrirAlLlegar && !leyendo) {
    setAbrirAlLlegar(false);
    setVentana((v) => ({ n: v.n + 1, salud }));
    setSaludAbierta(true);
  }

  function abrirLaSalud() {
    setAviso(null);
    if (leyendo) return setAbrirAlLlegar(true);
    setVentana((v) => ({ n: v.n + 1, salud }));
    setSaludAbierta(true);
  }
  /** Cierra la ventana. La dirección ya es /cuenta/datos: no se toca (B1). */
  function cerrarSalud() {
    setSaludAbierta(false);
  }

  return (
    // `h-av-cor-*` de la 4c: en computadora, mientras está el aviso largo (el correo nuevo; lo de la salud borrada ya es el
    // corto, primera crítica de la alumna), las migas de arriba del título van a 0 en 150 ms y regresan al irse (al empezar a salir el aviso, como lo
    // demás que se apaga con él: `data-apaga-con-aviso` en alumna.css da la transición y la quita con «reducir movimiento»).
    // Apagadas, tampoco se tocan ni las alcanza el teclado (`invisible`).
    <div
      data-mis-datos
      className={cn(
        'flex w-full flex-col gap-4 lg:mx-auto lg:max-w-[560px] lg:gap-6',
        aviso && largo && "lg:[&:has([data-aviso]:not([data-saliendo]))_[data-apaga-con-aviso~='migas']]:opacity-0 lg:[&:has([data-aviso]:not([data-saliendo]))_[data-apaga-con-aviso~='migas']]:invisible",
      )}
    >
      <CuentaCabeza et="Mis datos" titulo="Mis datos" regresa={{ href: '/cuenta', nombre: 'Cuenta' }} />
      {/* `.f2-ls`: 4 px arriba y abajo, 16 a los lados; una línea fina entre renglones. */}
      <section aria-label="Tus datos" className={cn(CARD, 'px-4 py-1')}>
        <Renglon icon={User} etiqueta={DATOS.nombre.etiqueta} valor={datos.nombreCompleto} onCambiar={() => abrirDato('nombre')} />
        <Renglon icon={Smartphone} etiqueta={DATOS.cel.etiqueta} valor={datos.celular ?? 'Sin celular'} onCambiar={() => abrirDato('cel')} />
        <Renglon icon={Cake} etiqueta={DATOS.cumple.etiqueta} valor={datos.cumple ?? 'Sin cumpleaños'} onCambiar={() => abrirDato('cumple')} />
        <Renglon icon={Mail} etiqueta="Correo" valor={correoPartible(datos.correo)} enviando={enviandoCorreo} onCambiar={cambiarCorreo} />
        {/* `contactoL` (primera crítica, PC5): sin contacto, «Sin contacto» y «Agregar»; con él, el nombre y el celular en gris, que
            no se parte (`.gl-cto b i`), y «Cambiar». Desde el 2026-12-16 se guardan juntos; lo que la 0028 copió con solo uno
            se enseña como está hasta que ella lo cambie. */}
        <Renglon
          icon={Phone}
          etiqueta={DATOS.contacto.etiqueta}
          valor={
            datos.contacto ? (
              <>
                {datos.contacto.nombre}
                {datos.contacto.nombre && datos.contacto.celular ? ' ' : null}
                {datos.contacto.celular ? <span className="font-normal whitespace-nowrap text-(--a-txt2)">{datos.contacto.celular}</span> : null}
              </>
            ) : (
              'Sin contacto'
            )
          }
          liga={datos.contacto ? 'Cambiar' : 'Agregar'}
          ligaLabel={datos.contacto ? 'Cambiar tu contacto de emergencia' : 'Agregar tu contacto de emergencia'}
          onCambiar={() => abrirDato('contacto')}
        />
      </section>
      {/* `.f2-sa`: el ícono con aro fino y corazón tierra, el texto y la liga. */}
      <section aria-label="Tu salud" className={cn(CARD, 'flex items-center gap-3 p-4')}>
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full text-em shadow-[inset_0_0_0_1px_rgb(44_44_44/0.14)]">
          <Heart className="size-[18px]" strokeWidth={1.6} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className="font-medium">Tu salud</b>
          <span className="text-sm leading-[1.45] text-(--a-txt2)">{datos.permisoEl ? `Nos diste tu permiso el ${datos.permisoEl}.` : 'Aún no nos cuentas cómo llegas. Tu coach lo lee antes de tu clase.'}</span>
        </span>
        {/* En computadora abre la ventana aquí mismo, sin navegar; en celular (y antes de saber el ancho), la página. */}
        {/* Sin adelantarse a cargar /cuenta/salud: esa página lee lo de su salud y en computadora no se visita. */}
        <Link
          ref={ligaSalud}
          href="/cuenta/salud"
          prefetch={false}
          className={LIGA}
          onClick={(e) => {
            if (!desktop) return;
            e.preventDefault();
            abrirLaSalud();
          }}
        >
          {/* A13 del C8: a la vista, la palabra corta del dibujo; el lector oye de qué es («Llenarlo tu salud»). */}
          <span>
            {datos.permisoEl ? 'Actualizar' : 'Llenarlo'}
            <span className="sr-only"> tu salud</span>
          </span>
        </Link>
      </section>
      <CerrarTodos />
      {/* `.f2-bc`: al centro en celular, a la izquierda en computadora; «Escríbenos» es una `.lnk` (44 px de alto). */}
      <p className="text-center text-sm leading-[1.45] text-(--a-txt2) lg:text-left">
        ¿Quieres borrar tu cuenta?{' '}
        {datos.waBorrarCuenta ? (
          <a href={datos.waBorrarCuenta} target="_blank" rel="noreferrer" className={cn(LIGA, 'max-lg:font-semibold')}>
            {/* El texto escondido va dentro del `span`: `.a-lnk > span` lo volvería parte del renglón (A1 del C8). */}
            <span>
              Escríbenos{EN_WHATSAPP}
            </span>
          </a>
        ) : (
          'Escríbenos'
        )}
      </p>
      <HojaDato
        dato={dato}
        datos={datos}
        onClose={() => setDato(null)}
        onListo={(d) => {
          setDato(null);
          router.refresh();
          avisar(DATOS[d].listo);
        }}
      />
      <HojaCorreo
        open={correo}
        actual={datos.correo}
        waTomado={datos.waCorreoTomado}
        deHoy={deHoy}
        waViejo={datos.waCorreoViejo}
        waCodigo={datos.waCodigo}
        onProbado={() => setProbado(true)}
        onClose={() => setCorreo(false)}
        onListo={(nuevo) => {
          setCorreo(false);
          router.refresh();
          // Celular y tableta, el corto; computadora, el largo con el correo nuevo.
          if (desktop) avisar(correoListoPc(nuevo), true);
          else avisar(CORREO_LISTO);
        }}
      />
      {/* `.hoja.f2-sv`: 540 px, con «Mis datos» arriba del título; el formulario con 14 px arriba y 6 abajo. En computadora la
          ventana no rueda entera (bloque 14, F1, `.p14f-win`): la cabeza y el pie se quedan y rueda lo de en medio
          (`TuSaludForm` con `enVentana` pone las tres piezas; su aire va en cada una). */}
      <ASheet open={saludAbierta} onClose={cerrarSalud} size="ml" className={VENTANA_SALUD}>
        <TuSaludForm
          key={ventana.n}
          salud={ventana.salud}
          enVentana
          // «Mis datos» con renglón de 1.5 (18 px, como siempre), para que con la letra al 150 % no se encime (F2).
          cabeza={<ASheetHeader compact step={<p className={cn(ET, 'leading-normal')}>Mis datos</p>} title="Tu salud" />}
          lead="Cuéntale a tu coach cómo llegas."
          cuerpoClassName="pt-3.5 pb-1.5"
          onGuardada={() => {
            cerrarSalud();
            releer();
            avisar(SALUD_TEXTOS.guardada);
          }}
          onBorrar={() => {
            // Una ventana a la vez: primero se cierra la de Tu salud.
            cerrarSalud();
            setBorrar(true);
          }}
        />
      </ASheet>
      <BorrarSalud
        open={borrar}
        focoAlBorrar={() => ligaSalud.current}
        onClose={() => {
          // «No, dejarlos»: regresa a Tu salud, con lo guardado.
          setBorrar(false);
          abrirLaSalud();
        }}
        onBorrada={() => {
          setBorrar(false);
          releer();
          if (desktop) avisar(SALUD_TEXTOS.borradaPc);
          else avisar(SALUD_TEXTOS.borrada);
        }}
      />
      {/* Fuera de todo lo que se anima con `transform`: lo `fixed` de adentro se mide contra la pantalla. */}
      <AvisoListo aviso={aviso} onClose={() => setAviso(null)} />
    </div>
  );
}
