'use client';

import { Heart, TriangleAlert, User, Users } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState, useTransition, type ReactNode } from 'react';
import { alumnaPorCorreoAction, darDeAltaAction, paquetesParaVenderAction } from '@/app/panel/alumnas/actions';
import { Avatar } from '@/components/kit/avatar';
import { FieldMessage } from '@/components/kit/field-message';
import { ElegirPaquete } from '@/components/panel/alumnas/elegir-paquete';
import { PasoPago, SinPaquetes } from '@/components/panel/alumnas/pasos-venta';
import { useEnDuda, useFocoAlTitulo } from '@/components/panel/alumnas/use-pasos-hoja';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { useLectura } from '@/components/panel/use-lectura';
import { sinDetalle } from '@/lib/panel/clases/textos';
import { PhoneField } from '@/components/phone-field';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { describedBy } from '@/lib/aria-campo';
import { studioDate } from '@/lib/booking/time';
import { CURVA_UI } from '@/lib/curva';
import type { ParaVender } from '@/lib/equipo/para-vender';
import {
  ALTA_YA_QUEDO, correoEsDe, DATOS_VACIOS, datosCompletos, guardarAlta, nuevaApertura, pasosDeAlta, PIE_SALUD, puntitos, sigueSinMuestra, sinLaMuestra, textoListoAlta,
  type CampoDatos, type DatosEscritos, type PasoAlta,
} from '@/lib/panel/alumnas/alta';
import { hrefDeAlumna } from '@/lib/panel/alumnas/direccion';
import { PAGO_VACIO, QUE_ALTA, type EstadoPago } from '@/lib/panel/alumnas/pago';
import { avisoVentaGuardada, esDeLaMuestra, noSePudo, nuevoAltaId, nuevoVentaId, pagoAlEmpezar, paqueteElegido, venceEl, YA_QUEDO, type AvisoGuardada } from '@/lib/panel/alumnas/venta';
import { AvisoVentaGuardada } from '@/components/panel/alumnas/como-paga';
import type { AlumnaElegida } from '@/lib/panel/ultimas-alumnas';
import { useVentana } from '@/lib/use-ventana';
import { cn } from '@/lib/utils';
import { salvoRedireccion } from '@/lib/panel/sin-sesion';

/*
 * «Alumna nueva» (spec 7 y 8; bloque 2, `nuevaP`, p2-linea.js:297-307; el pago, `pago6` del bloque 6). Tres pasos en la
 * misma hoja: sus datos, con qué empieza y cómo paga. Nada se guarda hasta el último botón. Lo puro y el dinero
 * (`guardarAlta`, la venta pendiente con la llave de su celular) están en `alta.ts`; aquí solo se pinta lo que dice.
 * `Puntitos`, `FilaQuien` y `CorreoYaEs` los usan también «Llegó sin reserva» (13) y «Vender y reservar» (14).
 */

export { DATOS_VACIOS, type DatosEscritos };

/** Quien se acaba de dar de alta, o la que ya tiene ese correo. */
export type AlumnaDeAlta = Pick<AlumnaElegida, 'id' | 'name' | 'lastName'>;

type Errores = Partial<Record<CampoDatos, string>>;

/**
 * Los puntitos de los pasos (b2-pa, p2-linea.css:221-224): el de ahora ancho, los de antes llenos. `role="img"`: un
 * párrafo no puede llevar nombre y el lector no diría el paso (M6).
 */
export function Puntitos({ n, de }: { n: number; de: number }) {
  const quieto = useReducedMotion();
  return (
    <div role="img" aria-label={`Paso ${n} de ${de}`} className="-my-1.5 flex justify-center gap-1.5">
      {Array.from({ length: de }, (_, i) => (
        <motion.i
          key={i}
          layout={!quieto}
          transition={{ duration: 0.25, ease: CURVA_UI }}
          data-punto={i + 1 === n ? 'ahora' : i + 1 < n ? 'ya' : 'falta'}
          className={cn('block h-2 rounded-full', i + 1 === n ? 'w-6 bg-ink' : 'w-2', i + 1 < n ? 'bg-ink' : i + 1 > n && 'bg-ink/20')}
        />
      ))}
    </div>
  );
}

/**
 * Quién es, en un renglón (b1-per, p1-linea.css:66-69): la inicial, su nombre y debajo «Alumna nueva», «Sin clases» o su
 * paquete. Sin detalle (la que ya tiene clases, que no compra), solo su nombre: sin renglón vacío (I4). Para la 13 y la 14.
 */
export function FilaQuien({ nombre, detalle }: { nombre: string; detalle?: string }) {
  return (
    <div className="flex min-h-16 items-center gap-3 rounded-[1.375rem] bg-surface px-3.5 py-2.5 shadow-card">
      <Avatar name={nombre} className="size-10 text-[0.9375rem]" />
      <span className="flex min-w-0 flex-1 flex-col leading-[1.3]">
        <b className="truncate text-[1.0625rem] font-medium">{nombre}</b>
        {detalle ? (
          <span data-detalle className="truncate text-[0.875rem] text-muted-ink">
            {detalle}
          </span>
        ) : null}
      </span>
    </div>
  );
}

/**
 * «Ya tenemos a … con ese correo.» y «Abrir su ficha» (b2-ya, p2-linea.css:216-219; p2-linea.js:294; el ícono `user`).
 * Es error: va solo (D-54). Con `alAbrir` (desde Alumnas: `abrirFicha`, que deja el filtro y la búsqueda), la liga no
 * navega; sin él (desde Clases), la liga lleva a su ficha y la hoja se va con la página (M13). La liga es `c-tx`
 * (libre-c.css:23): la variante `link` de la 3d, sin raya en celular.
 */
export function CorreoYaEs({ id, alumna, alAbrir }: { id?: string; alumna: AlumnaDeAlta; alAbrir?: (id: string) => void }) {
  return (
    <p id={id} role="alert" className="mece grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 text-[0.875rem] leading-[1.35] font-medium">
      <User className="size-[1.125rem] text-em" strokeWidth={1.8} aria-hidden />
      <span className="min-w-0">{correoEsDe(`${alumna.name} ${alumna.lastName}`.trim())}</span>
      <Link
        href={hrefDeAlumna(alumna.id)}
        onClick={
          alAbrir
            ? (e) => {
                e.preventDefault();
                alAbrir(alumna.id);
              }
            : undefined
        }
        className={buttonVariants({ variant: 'link', className: 'col-start-2 justify-self-start' })}
      >
        Abrir su ficha
      </Link>
    </p>
  );
}

/**
 * Un campo de la línea (c-cp, libre-c.css:111-116) con las piezas del kit de la 3d (4.5), como `Campo` de «Corregir sus
 * datos» (tarea 8, privado en `hoja-datos.tsx`). A diferencia de aquel, un `error` vacío marca el campo sin texto (el correo
 * de otra: el aviso va en `CorreoYaEs`).
 */
function Campo({ etiqueta, valor, alCambiar, error, tipo = 'text', max, descrito }: { etiqueta: string; valor: string; alCambiar: (v: string) => void; error?: string; tipo?: 'text' | 'email'; max: number; descrito?: string }) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{etiqueta}</Label>
      <Input
        id={id}
        type={tipo}
        inputMode={tipo === 'email' ? 'email' : undefined}
        maxLength={max}
        autoComplete="off"
        value={valor}
        onChange={(e) => alCambiar(e.target.value)}
        aria-invalid={error !== undefined ? true : undefined}
        aria-describedby={describedBy(error && `${id}-error`, descrito)}
      />
      <FieldMessage id={`${id}-error`}>{error || undefined}</FieldMessage>
    </div>
  );
}

/**
 * Sus datos (formaN, p2-linea.js:291-295; b2-fo y b2-dos, p2-linea.css:214-215). El celular es `PhoneField`, el mismo de
 * «Corregir sus datos» (tarea 8): las ladas de la app de la alumna y la piel de la 3d (4.5); sin la bandera del dibujo,
 * como allá. `errores` con clave y texto vacío: marca el campo sin texto.
 */
export function PasoDatos({ datos, alCambiar, errores, correoDescrito }: { datos: DatosEscritos; alCambiar: (d: DatosEscritos) => void; errores: Errores; correoDescrito?: string }) {
  const id = useId();
  const pon = (c: CampoDatos) => (v: string) => alCambiar({ ...datos, [c]: v });
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2.5">
        <Campo etiqueta="Nombre" valor={datos.name} alCambiar={pon('name')} error={errores.name} max={60} />
        <Campo etiqueta="Apellido" valor={datos.lastName} alCambiar={pon('lastName')} error={errores.lastName} max={60} />
      </div>
      <PhoneField id={`${id}-celular`} label="Celular" value={datos.phone} onChange={pon('phone')} error={errores.phone || undefined} />
      <Campo etiqueta="Correo" tipo="email" valor={datos.email} alCambiar={pon('email')} error={errores.email} max={254} descrito={correoDescrito} />
    </div>
  );
}

export type PropsPasosAlta = {
  alCrear: (a: AlumnaDeAlta) => void;
  volver?: () => void;
  cerrar: () => void;
  conReservar?: boolean;
  /** «Abrir su ficha» del correo de otra sin salir de Alumnas (`abrirFicha`); sin esto, la liga navega a su ficha (M13). */
  alAbrirFicha?: (id: string) => void;
};

const ICONO_ALTA = <Users />;
/** No se pudieron leer los paquetes (sin red o el servidor falló): H, dibujo de lo apartado. */
export const PAQUETES_SIN_LEER = 'No se pudieron cargar los paquetes. Revisa tu internet y vuelve a intentar.';

/** Alumna nueva en tres pasos, dentro de una hoja abierta (spec 7). Nada se guarda hasta el último botón. */
export function PasosAlta({ alCrear, volver, cerrar, conReservar = false, alAbrirFicha }: PropsPasosAlta) {
  const router = useRouter();
  const quieto = useReducedMotion();
  // Alta solo en celular y solo en sus datos, como el dibujo (`b1-alta` con `eq === 'cel'`, p2-linea.js:306): desde 600
  // (ventana, D-66) mide lo que su contenido (el usuario, 2026-12-13).
  const ventana = useVentana();
  // Los ids de esta apertura, uno por celular (`Apertura`, alta.ts): el primero con los nacidos al montar, cada celular
  // nuevo con ids nuevos. Al guardar se usan los de un alta que quedó en duda para ese celular, o los de esa llave aquí.
  // Se quedan en los reintentos.
  const [apertura] = useState(() => nuevaApertura({ altaId: nuevoAltaId(), ventaId: nuevoVentaId() }, () => ({ altaId: nuevoAltaId(), ventaId: nuevoVentaId() })));
  const idYaEs = useId();
  const [hoy] = useState(() => studioDate(new Date()));
  const [paso, setPaso] = useState<PasoAlta>('datos');
  const [datos, setDatos] = useState<DatosEscritos>(DATOS_VACIOS);
  const [errores, setErrores] = useState<Errores>({});
  const [yaEs, setYaEs] = useState<AlumnaDeAlta | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [estado, setEstado] = useState<EstadoPago>(PAGO_VACIO);
  const [error, setError] = useState<string | null>(null);
  // Ya había quedado con otra forma de pago (caso 15): la hoja se queda y avisa con cuál; la boleta, la de esa venta.
  const [guardada, setGuardada] = useState<{ aviso: AvisoGuardada; nombre: string; abajo: string } | null>(null);
  const [intento, setIntento] = useState(0);
  const [sinMuestra, setSinMuestra] = useState(false);
  const [ocupada, empezar] = useTransition();
  // El doble toque, antes de que el botón se apague (como la 4).
  const enviando = useRef(false);

  // La red se cayó al guardar (o el servidor tronó) y no se sabe qué quedó: al cerrar la hoja, o al salir de estos pasos
  // (dentro de reservar, «Regresar»), se vuelve a leer la pantalla. Si la falla llega con la hoja ya cerrada, de una vez.
  const { quedoEnDuda, seSupo } = useEnDuda(); // use-pasos-hoja.ts

  const lectura = useLectura(`alta|${intento}`, () => paquetesParaVenderAction(null));
  // Lo último que se leyó se queda mientras se vuelve a leer (con `pideReleer`): lo elegido y los montos no se pierden.
  const [pv, setPv] = useState<ParaVender | null>(null);
  if (lectura?.tipo === 'lista' && lectura.datos !== pv) setPv(lectura.datos);
  const releyendo = lectura?.tipo === 'cargando' && pv !== null;
  // Mientras la lectura no llega, se ofrece el paso del paquete (el servidor vuelve a revisar).
  const vende = !pv || pv.puede.vender || pv.puede.cortesia;
  const pasos = pasosDeAlta(vende);
  // La muestra que el servidor no le dio (su celular ya la tomó con otra cuenta) se apaga aquí: la nueva no tiene id (M8).
  const paquetes = pv ? (sinMuestra ? sinLaMuestra(pv.paquetes) : pv.paquetes) : [];
  // Al abrir, el recomendado, mientras no haya otro elegido (como la 4 y el dibujo, `S.ui.pk || '12'`; 7e). Al salir del
  // paso del paquete se fija (`alPago`): volver a leer los paquetes ya no lo cambia (I1).
  const p = pv ? paqueteElegido(paquetes, key ?? paquetes.find((x) => x.recommended)?.key ?? null) : null;
  // El paquete elegido ya no está (dejó de venderse, o la muestra se apagó): se ve el paso del paquete con el error.
  const visto: PasoAlta = paso === 'pago' && pv && !p ? 'paquete' : paso;
  const nombre = datos.name.trim();
  const punto = puntitos(pasos, visto);
  // Al cambiar de paso, el botón que se tocó desaparece: el foco va al título de la hoja (el de la `Sheet`, `tabIndex=-1`),
  // que ya dice el paso nuevo. Al abrir, no: ahí lo pone la `Sheet`.
  const caja = useFocoAlTitulo(visto); // use-pasos-hoja.ts

  // Manda una vez; quien la llama ya tiene `enviando` puesto (el doble toque).
  const mandarAlta = async (conPaquete: boolean) => {
    const g = await guardarAlta(datos, apertura, conPaquete && p ? { p, estado } : null, darDeAltaAction);
    if (!g) return;
    const { vuelta: v, campo, mando } = g;
    switch (v.tipo) {
      case 'bien': {
        seSupo(); // la acción ya volvió a leer el panel (`revalidatePath`)
        const a = { id: v.data.studentId, name: mando.datos.name, lastName: mando.datos.lastName };
        if (!conReservar) avisarListo(textoListoAlta(a.name));
        alCrear(a);
        return;
      }
      case 'ya-quedo': {
        // Ya había quedado: la respuesta de antes se perdió y luego cambió algo (el correo, el paquete, el reparto). Sin
        // el texto del servidor («Vuelve a abrir …», que daría otra alumna u otra venta): se vuelve a leer y se cierra. Si
        // solo cambió la forma de pago, la hoja se queda y dice con cuál quedó (caso 15).
        seSupo();
        router.refresh();
        const aviso = mando.paquete && p ? avisoVentaGuardada(v.guardada, mando.paquete.pago) : null;
        if (aviso && p) {
          setGuardada({ aviso, nombre: p.name, abajo: venceEl(p, hoy) });
          return;
        }
        avisarListo(mando.paquete ? YA_QUEDO : ALTA_YA_QUEDO);
        cerrar(); // dentro de reservar, `cerrar` es `volver`: a buscar, donde ya sale ella
        return;
      }
      case 'releer':
        if (esDeLaMuestra(v.mensaje)) {
          setSinMuestra(true); // volver a leer con `null` la daría encendida (M8)
          setPaso('paquete'); // regresa al paquete con el error y los montos
        } else setIntento((n) => n + 1); // como la tarea 4: se queda con lo elegido y los montos
        setError(v.mensaje);
        return;
      case 'error':
        if (campo) {
          setErrores({ [campo]: v.mensaje });
          setPaso('datos');
          return;
        }
        setError(v.mensaje);
        return;
      case 'sin-respuesta':
        quedoEnDuda();
        setError(v.mensaje ?? noSePudo('dar de alta'));
        return;
    }
  };
  const alta = async (conPaquete: boolean) => {
    // Con paquete, solo con uno elegido; el pago que no cuadra lo frena `guardarAlta` (nada sale).
    if (enviando.current || (conPaquete && !p)) return;
    enviando.current = true;
    try {
      await mandarAlta(conPaquete);
    } finally {
      enviando.current = false;
    }
  };

  const seguir = () => {
    if (!datosCompletos(datos) || ocupada || enviando.current) return;
    // Desde ya: sin vender ni cortesía, «Darla de alta» guarda después de leer el correo, y un doble toque daría dos altas.
    enviando.current = true;
    setErrores({});
    setYaEs(null);
    setError(null);
    empezar(async () => {
      try {
        // Si esta lectura falla, se deja seguir: el servidor lo vuelve a revisar al guardar (`correo_existe`, campo `email`).
        const r = await alumnaPorCorreoAction(datos.email.trim()).catch(salvoRedireccion(() => null));
        if (r?.ok && r.data) {
          setYaEs(r.data);
          setErrores({ email: '' });
          return;
        }
        if (vende) setPaso('paquete');
        else await mandarAlta(false);
      } finally {
        enviando.current = false;
      }
    });
  };
  const guardar = (conPaquete: boolean) => {
    if (ocupada || releyendo || enviando.current) return;
    setError(null);
    empezar(() => alta(conPaquete));
  };
  // Al salir del paso del paquete, lo elegido se fija, también el recomendado que nadie tocó (I1). Con solo cortesía (sin
  // `paquetes.vender`), «¿Cómo paga?» empieza en cortesía y sin las formas, como la tarea 4.
  const alPago = () => {
    if (!p) return;
    setKey(p.key);
    setError(null);
    if (pv && !pv.puede.vender) setEstado(pagoAlEmpezar(pv.puede));
    setPaso('pago');
  };

  let cuerpo: ReactNode;
  // Sus tres pasos llevan la ✕ (D-69; crítica 1, 2026-12-15): el de los datos desde Alumnas, sin «Cancelar», que solo salía;
  // dentro de reservar («¿Quién es?»), «¿Con qué empieza …?» y «¿Cómo paga …?», con su «Regresar» y la ✕. Mientras lee o da
  // de alta, sin ✕ (`Sheet`, `sinSalida`), como «Regresar», que tampoco sale.
  const conX = !ocupada;
  let encabezado: ReactNode;
  if (guardada) {
    // Ya había quedado con otra forma de pago (caso 15): el aviso pone su encabezado (con la ✕) y no trae botón.
    encabezado = null;
    cuerpo = <AvisoVentaGuardada {...guardada} />;
  } else if (visto === 'datos') {
    encabezado = <CambiaEncabezado icono={conReservar ? null : ICONO_ALTA} titulo={conReservar ? '¿Quién es?' : 'Alumna nueva'} alta={ventana !== true} sinSalida={conX} />;
    cuerpo = (
      <CuerpoHojaD33
        apoyo={yaEs || Object.keys(errores).length > 0 ? [] : [<Pie key="salud" icono={<Heart />}>{PIE_SALUD}</Pie>]}
        error={error}
        botones={
          <BotonesHoja
            principal={
              <Button onClick={seguir} disabled={!datosCompletos(datos) || yaEs !== null} loading={ocupada}>
                {vende ? 'Seguir: su paquete' : ocupada ? 'Dándola de alta…' : 'Darla de alta'}
              </Button>
            }
            // Solo dentro de reservar, su «Regresar»; desde Alumnas, sin «Cancelar»: sale con la ✕ (D-69; crítica 1, 2026-12-15).
            // El paso único, mientras da de alta: sin «Regresar» (dibujo de lo apartado, H, 2026-12-12).
            secundario={
              !volver || (!vende && ocupada) ? undefined : (
                <Button variant="outline" onClick={volver} disabled={ocupada}>
                  Regresar
                </Button>
              )
            }
          />
        }
      >
        {punto ? <Puntitos {...punto} /> : null}
        <PasoDatos
          datos={datos}
          alCambiar={(d) => {
            setSinMuestra((sin) => sigueSinMuestra(sin, datos, d)); // otro celular puede tomar la muestra
            setDatos(d);
            setYaEs(null);
            setErrores({});
          }}
          errores={errores}
          correoDescrito={yaEs ? idYaEs : undefined}
        />
        {yaEs ? <CorreoYaEs id={idYaEs} alumna={yaEs} alAbrir={alAbrirFicha} /> : null}
      </CuerpoHojaD33>
    );
  } else if (visto === 'paquete') {
    encabezado = <CambiaEncabezado icono={null} titulo={`¿Con qué empieza ${nombre}?`} sinSalida={conX} />;
    // Sin paquetes a la venta, el único camino es el botón principal: «Darla de alta sin paquete» (H, punto 14).
    const sinNinguno = !!pv && paquetes.length === 0;
    cuerpo = (
      <CuerpoHojaD33
        error={error}
        botones={
          <>
            {sinNinguno ? (
              <BotonesHoja
                principal={
                  <Button onClick={() => guardar(false)} loading={ocupada}>
                    {ocupada ? 'Dándola de alta…' : 'Darla de alta sin paquete'}
                  </Button>
                }
              />
            ) : (
              <BotonesHoja
                principal={
                  <Button onClick={alPago} disabled={!p || ocupada}>
                    Seguir: cómo paga
                  </Button>
                }
                secundario={
                  <Button variant="outline" onClick={() => guardar(false)} loading={ocupada}>
                    {ocupada ? 'Dándola de alta…' : 'Sin paquete por ahora'}
                  </Button>
                }
              />
            )}
            {/* b2-re (p2-linea.css:268): al centro, 40 de alto, −6 arriba. Mientras da de alta no sale (H). */}
            {ocupada ? null : (
              <Button
                variant="link"
                className="-mt-1.5 min-h-10 self-center"
                onClick={() => {
                  setError(null);
                  setPaso('datos');
                }}
              >
                Regresar
              </Button>
            )}
          </>
        }
      >
        {punto ? <Puntitos {...punto} /> : null}
        {!pv && lectura?.tipo === 'error' ? (
          // Ícono y letra, al centro, con «Intentar de nuevo» abajo (H; `.aviso` con `err cen`). Si el servidor dijo qué pasa, su texto.
          <div className="flex flex-col items-center pt-0.5 pb-1">
            <p role="alert" className="mece text-center text-[0.875rem] leading-[1.35] font-medium text-balance text-em">
              <TriangleAlert className="mr-2 inline-block size-5 align-[-0.3125rem]" strokeWidth={1.8} aria-hidden />
              {sinDetalle(lectura.mensaje) ? PAQUETES_SIN_LEER : lectura.mensaje}
            </p>
            <Button variant="link" onClick={() => setIntento((n) => n + 1)}>
              Intentar de nuevo
            </Button>
          </div>
        ) : !pv ? (
          // Seis huesos con la forma de los paquetes (H: `.pks` con huesos de 78 y radio 20), en su misma rejilla.
          <Forma renglones={6} alto={78} className="grid grid-cols-2 gap-2 lg:grid-cols-3 [&>[data-hueso]]:rounded-[1.25rem]" />
        ) : sinNinguno ? (
          // En computadora con su aire de pantalla (`.pn.pc .tro{padding:56px 12px}`, linea.css:300; lo apartado, H): la
          // ventana no se encoge con el aviso corto. Aquí y no en la pieza: las demás hojas que la usan no cambian.
          <div className="lg:py-13">
            <SinPaquetes />
          </div>
        ) : (
          // Mientras guarda («Sin paquete por ahora»), los paquetes van apagados y a .45 (H; `.pks.apagado`).
          <div className={cn('motion-safe:transition-opacity motion-safe:duration-200 motion-safe:ease-ui', ocupada && 'opacity-45')}>
            <ElegirPaquete
              paquetes={paquetes}
              elegido={p?.key ?? null}
              alElegir={(k) => {
                setKey(k);
                setError(null);
                // Si el paquete que iba a pagar dejó de venderse (se ve este paso con el error), elegir otro no salta solo al
                // pago: se sigue con «Seguir: cómo paga», como siempre.
                setPaso('paquete');
              }}
              apagado={ocupada}
            />
          </div>
        )}
      </CuerpoHojaD33>
    );
  } else {
    // visto === 'pago' (y hay paquete y lectura: si no, se ve el paso del paquete). `PasoPago` es el de la tarea 4: con
    // `guardando`, las formas, los montos y la cortesía van apagados y «Regresar» no sale.
    encabezado = <CambiaEncabezado icono={null} titulo={`¿Cómo paga ${nombre}?`} centrado sinSalida={conX} />;
    cuerpo = (
      <PasoPago
        paquete={p!}
        abajo={venceEl(p!, hoy)}
        pago={estado}
        alCambiar={(e) => {
          setEstado(e);
          setError(null);
        }}
        puede={pv!.puede}
        error={error}
        guardando={ocupada}
        guardandoTexto="Dándola de alta…"
        releyendo={releyendo}
        alRegresar={() => {
          setError(null);
          setPaso('paquete');
        }}
        alPagar={() => guardar(true)}
        que={QUE_ALTA}
        arriba={punto ? <Puntitos {...punto} /> : null}
      />
    );
  }

  return (
    <>
      {encabezado}
      {/* El paso cambia dentro de la hoja, sin volver a subirla (spec 3, «Efectos»), como «Vender paquete». */}
      <motion.div ref={caja} key={visto} initial={quieto ? false : { opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.22, ease: CURVA_UI }}>
        {cuerpo}
      </motion.div>
    </>
  );
}
