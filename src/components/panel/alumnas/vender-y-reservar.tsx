'use client';

import { Ticket, Users } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useRef, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { fichaAlumnaAction, paquetesParaVenderAction, recibirAlumnaAction, venderPaqueteAction } from '@/app/panel/alumnas/actions';
import { claseAction } from '@/app/panel/clases/actions';
import { ElegirPaquete } from '@/components/panel/alumnas/elegir-paquete';
import { FilaQuien, Puntitos } from '@/components/panel/alumnas/pasos-alta';
import { PasoPago, SinPaquetes } from '@/components/panel/alumnas/pasos-venta';
import { useEnDuda, useFocoAlTitulo } from '@/components/panel/alumnas/use-pasos-hoja';
import { BoletoClase } from '@/components/panel/boleto-clase';
import { FiguraLugares } from '@/components/panel/figura-lugares';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import { laHora, studioDate } from '@/lib/booking/time';
import { CURVA_UI } from '@/lib/curva';
import type { ParaVender } from '@/lib/equipo/para-vender';
import { guardarSoloElPaquete, guardarVenderYReservar, nuevaApertura, puntitos } from '@/lib/panel/alumnas/alta';
import { PAGO_VACIO, QUE_VENDER_Y_RESERVAR, pagoParaEnviar, type EstadoPago } from '@/lib/panel/alumnas/pago';
import { AvisoVentaGuardada } from '@/components/panel/alumnas/como-paga';
import { abajoSoloElPaquete, ofreceSoloElPaquete, queHacerTras, queHacerTrasSoloElPaquete, trasLeerLaClase } from '@/lib/panel/alumnas/vender-y-reservar';
import { abajoDeLaClase, nuevoVentaId, pagoAlEmpezar, paqueteElegido, titulosDeVenta, type AvisoGuardada } from '@/lib/panel/alumnas/venta';
import type { VenderYReservarProps } from '@/lib/panel/entradas-alumnas';
import { lugaresDeClase } from '@/lib/panel/lugares';
import { diaDeLaClase, textoLugares } from '@/lib/panel/reservar';
import { salvoRedireccion } from '@/lib/panel/sin-sesion';

/*
 * «Vender un paquete» dentro de reservar (spec 6.2; bloque 6, `vender6`, p6-linea.js:286-305; el pago, `pago6h`). La pinta
 * `PasosReservar` en lugar de sus pasos, dentro de la misma hoja (cambio 6 de Hoy y Clases): qué paquete, en qué lugar y cómo
 * paga. Todo se guarda al final en una sola llamada (`recibirAlumnaAction`, una transacción: las dos cosas o ninguna). El
 * dinero y la venta pendiente (llave `vender-y-reservar:${studentId}:${classId}`) están en `guardarVenderYReservar`
 * (`alta.ts`); aquí solo se pinta lo que dice. Sin ícono en ninguno de sus pasos (el primero de la hoja es el de reservar;
 * respuesta 5 del usuario, D-33). Sin «Deshacer» (spec).
 *
 * Lo apartado de Alumnas, parte 2 (dibujo aprobado el 2026-12-12, `alumnas-apartados-2-2026-12-12`): abre sin paquete elegido
 * y el botón apagado dice «Elige un paquete» (tarjeta 1); sus pasos traen «Regresar» y, además, la ✕ (D-69, punto 4; crítica
 * 1, 2026-12-15), menos mientras guarda (`conX`). Si la clase
 * se llena, la hoja deja de ser un paso (tarjeta 2): el ícono, «Esta clase ya está llena», el boleto, «A … no se le vendió
 * nada.», con la ✕ y sin «Regresar»; ofrece «Ver las clases de este día» y «Venderle solo el paquete», que sigue a «¿Cómo
 * paga …?» con el paquete ya elegido y vende sin reservar (`guardarSoloElPaquete`, la venta de la ficha).
 */

const PASOS = ['paquete', 'lugar', 'pago'] as const;
/**
 * `llena`: la clase se llenó entre los pasos (M7). `solo`: «Venderle solo el paquete», «¿Cómo paga …?» sin reservar. Ninguno
 * lleva puntitos.
 */
type Paso = (typeof PASOS)[number] | 'llena' | 'solo';
/** Lo que se ve: el paso, o `solo-paquete` si al vender solo el paquete el elegido dejó de venderse. */
type Visto = Paso | 'solo-paquete';
const ICONO_LLENA = <Users />;
const ICONO_NADA = <Ticket />;

export function VenderYReservar({ alumna, clase: inicial, reformerId, volver, verClases, cerrar }: VenderYReservarProps) {
  const router = useRouter();
  const quieto = useReducedMotion();
  // Los ids de esta apertura (`Apertura`, alta.ts). `PasosReservar` monta esta entrada cada vez que se toca «Venderle un
  // paquete» (y la hoja de reservar se monta de nuevo en cada apertura): al guardar se usa el de una venta que quedó en duda
  // para ella en esta clase, o el nacido aquí; se queda en los reintentos.
  const [apertura] = useState(() => nuevaApertura({ ventaId: nuevoVentaId() }, () => ({ ventaId: nuevoVentaId() })));
  const [hoy] = useState(() => studioDate(new Date()));
  const [clase, setClase] = useState(inicial);
  const [paso, setPaso] = useState<Paso>('paquete');
  const [key, setKey] = useState<string | null>(null);
  // Nace con el lugar que ya eligió en reservar, si eligió. Si ya se tomó, el servidor lo dice al final (lugar ganado).
  const [lugar, setLugar] = useState<string | null>(reformerId);
  const [estado, setEstado] = useState<EstadoPago>(PAGO_VACIO);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  // Ya había quedado con otra forma de pago (caso 15): la hoja se queda y avisa con cuál; la boleta, la de esa venta.
  const [guardada, setGuardada] = useState<{ aviso: AvisoGuardada; nombre: string; abajo: string } | null>(null);
  const [ocupada, empezar] = useTransition();
  const enviando = useRef(false); // el doble toque, antes de que el botón se apague (como la 4)
  const { quedoEnDuda, seSupo } = useEnDuda();

  const lectura = useLectura(`vyr|${alumna.id}|${intento}`, () => paquetesParaVenderAction(alumna.id));
  // Lo último leído se queda mientras se vuelve a leer (con `pideReleer`): lo elegido y los montos no se pierden.
  const [pv, setPv] = useState<ParaVender | null>(null);
  if (lectura?.tipo === 'lista' && lectura.datos !== pv) setPv(lectura.datos);
  const releyendo = lectura?.tipo === 'cargando' && pv !== null;
  // Abre sin ninguno elegido («El recomendado» conserva su estrella; dibujo de lo apartado, parte 2, tarjeta 1). La muestra
  // que ya tomó sale apagada (`yaLaTomo`) y no cuenta como elegida.
  const p = pv ? paqueteElegido(pv.paquetes, key) : null;
  // El paquete dejó de venderse (o era la muestra ya tomada): el paso del paquete. Sin lugar (lo ganó alguien), el del
  // lugar: el pago siempre lo tiene.
  // Lo que ya tiene (de su ficha), para decir cuándo vence lo que se le vende solo; se lee desde que la clase se llena.
  // Sin ella leída no se le vende solo el paquete (`ofreceSoloElPaquete`): la boleta y el «Listo» mentirían sobre el vencimiento.
  const conLaFicha = paso === 'llena' || paso === 'solo';
  const suFicha = useLectura(conLaFicha ? `vyr-ficha|${alumna.id}` : null, () => fichaAlumnaAction(alumna.id));
  const tiene = suFicha?.tipo === 'lista' ? suFicha.datos : null;
  const visto: Visto =
    paso === 'llena' || (paso === 'solo' && !tiene)
      ? 'llena'
      : paso === 'solo'
        ? p
          ? 'solo'
          : 'solo-paquete'
        : paso !== 'paquete' && pv && !p
          ? 'paquete'
          : paso === 'pago' && !lugar
            ? 'lugar'
            : paso;
  const punto = visto === 'paquete' || visto === 'lugar' || visto === 'pago' ? puntitos(PASOS, visto) : null;
  const completo = `${alumna.name} ${alumna.lastName}`.trim();
  const numero = clase.lugares.find((l) => l.reformer.id === lugar)?.reformer.number ?? null;
  const caja = useFocoAlTitulo(visto);

  const ir = (a: Paso) => {
    setError(null);
    setPaso(a);
  };
  // Solo con uno elegido: mientras no, el botón va apagado y dice «Elige un paquete».
  const alLugar = () => {
    if (!p) return;
    ir('lugar');
  };
  // Con solo cortesía (sin `paquetes.vender`), «¿Cómo paga?» empieza en cortesía y sin las formas, como la tarea 4.
  const alPago = () => {
    if (!lugar) return;
    if (pv && !pv.puede.vender) setEstado(pagoAlEmpezar(pv.puede));
    ir('pago');
  };

  // «Venderle solo el paquete»: «¿Cómo paga …?» con el que ya eligió. Con solo cortesía, empieza en cortesía, como `alPago`.
  const alSolo = () => {
    if (!tiene) return;
    if (pv && !pv.puede.vender) setEstado(pagoAlEmpezar(pv.puede));
    ir('solo');
  };

  // Manda una vez; quien la llama ya tiene `enviando` puesto (el doble toque).
  const mandar = async () => {
    if (!p || !lugar) return;
    const v = await guardarVenderYReservar({ classId: clase.id, reformerId: lugar, studentId: alumna.id }, apertura, { p, estado }, recibirAlumnaAction);
    if (!v) return; // el pago no cuadra: nada salió (el botón ya va apagado)
    // Qué hacer con cada respuesta: `queHacerTras` y `trasLeerLaClase` (lib/panel/alumnas/vender-y-reservar.ts, con sus pruebas).
    const h = queHacerTras(v, { nombre: alumna.name, paquete: p, time: clase.time, mandado: pagoParaEnviar(estado, p.priceCents) });
    switch (h.tipo) {
      case 'listo':
        seSupo(); // con `bien`, la acción ya volvió a leer el panel (`revalidatePath`)
        if (h.releer) router.refresh();
        avisarListo(h.aviso);
        cerrar();
        return;
      case 'guardada':
        seSupo();
        router.refresh();
        setGuardada({ aviso: h.aviso, nombre: p.name, abajo: abajoDeLaClase(clase, h.lugar ?? numero ?? 0, hoy) });
        return;
      case 'releer-paquetes':
        // Se vuelven a leer sus paquetes, con lo elegido y los montos (la muestra tomada sale apagada y se ve el paso del paquete).
        setIntento((n) => n + 1);
        if (h.alPaquete) setPaso('paquete');
        setError(h.error);
        return;
      case 'en-duda':
        quedoEnDuda();
        setError(h.error);
        return;
      case 'leer-la-clase': {
        // Si la red se cae aquí, se queda la clase de antes: un rechazo dentro de la transición tiraría la hoja (M1).
        const nueva = await claseAction(clase.id).catch(salvoRedireccion(() => null));
        const t = trasLeerLaClase(h.q, nueva?.ok ? nueva.data : null, { clase, numero });
        setClase(t.clase);
        setLugar(null);
        setPaso(t.paso);
        setError(t.error);
        return;
      }
      case 'error':
        setError(h.error);
        return;
    }
  };
  // Vende solo el paquete, una vez (la venta de la ficha, sin clase ni lugar); qué hacer con cada respuesta, `queHacerTrasSoloElPaquete`.
  const mandarSolo = async () => {
    if (!p || !tiene) return;
    const v = await guardarSoloElPaquete({ classId: clase.id, studentId: alumna.id }, apertura, { p, estado }, venderPaqueteAction);
    if (!v) return; // el pago no cuadra: nada salió
    const h = queHacerTrasSoloElPaquete(v, { nombre: alumna.name, paquete: p, tiene, hoy, mandado: pagoParaEnviar(estado, p.priceCents) });
    switch (h.tipo) {
      case 'listo':
        seSupo();
        if (h.releer) router.refresh();
        avisarListo(h.aviso);
        cerrar();
        return;
      case 'guardada':
        seSupo();
        router.refresh();
        setGuardada({ aviso: h.aviso, nombre: p.name, abajo: abajoSoloElPaquete(tiene, p, hoy) });
        return;
      case 'releer-paquetes':
        setIntento((n) => n + 1);
        setError(h.error);
        return;
      case 'en-duda':
        quedoEnDuda();
        setError(h.error);
        return;
      case 'error':
        setError(h.error);
        return;
    }
  };
  const guardar = (solo = false) => {
    if (!p || (!solo && !lugar) || ocupada || releyendo || enviando.current) return;
    enviando.current = true;
    setError(null);
    empezar(async () => {
      try {
        await (solo ? mandarSolo() : mandar());
      } finally {
        enviando.current = false;
      }
    });
  };

  const boleto = (
    <BoletoClase
      dia={diaDeLaClase(clase.localDate, hoy)}
      hora={clase.time}
      coach={clase.coach}
      detalle={
        <>
          <FiguraLugares lugares={lugaresDeClase(clase)} etiqueta={`Clase de ${laHora(clase.time)}`} />
          {textoLugares(clase)}
        </>
      }
    />
  );

  // Los pasos con «Regresar» llevan también la ✕ (D-69, punto 4; crítica 1, 2026-12-15); mientras guarda, sin ✕ (`Sheet`,
  // `sinSalida`), como «Regresar», que tampoco sale.
  const conX = !ocupada;
  let encabezado: ReactNode;
  let cuerpo: ReactNode;
  if (guardada) {
    // Ya había quedado con otra forma de pago (caso 15): el aviso pone su encabezado (con la ✕) y no trae botón.
    encabezado = null;
    cuerpo = <AvisoVentaGuardada {...guardada} />;
  } else if (visto === 'llena') {
    // Tarjeta 2 del dibujo (`vyr-llena`): ya no es un paso (sin puntitos ni su renglón). Avisa y ofrece a dónde ir: con la ✕
    // y sin «Regresar». «Ver las clases de este día» cierra la hoja y deja ese día a la vista en Clases (`verElDia` de quien
    // abrió la hoja; decidido el 2026-12-12); «Venderle solo el paquete», a quien puede vender o dar cortesía.
    encabezado = <CambiaEncabezado icono={ICONO_LLENA} titulo="Esta clase ya está llena" sinSalida />;
    cuerpo = (
      <CuerpoHojaD33
        boleto={boleto}
        apoyo={[
          <Pie key="nada" icono={ICONO_NADA}>
            A {alumna.name} no se le vendió nada.
          </Pie>,
        ]}
        error={error}
        botones={
          <BotonesHoja
            // En computadora, en un renglón como el dibujo: con 24 de relleno los dos miden 437 y la ventana deja 436 (el
            // segundo bajaba por un punto); con 23 caben. Con la letra grande, el segundo baja (`BotonesHoja`).
            principal={<Button onClick={verClases} className="lg:px-[1.4375rem]">Ver las clases de este día</Button>}
            secundario={
              ofreceSoloElPaquete(pv?.puede, tiene) ? (
                <Button variant="outline" onClick={alSolo} className="lg:px-[1.4375rem]">
                  Venderle solo el paquete
                </Button>
              ) : undefined
            }
          />
        }
      />
    );
  } else if (visto === 'solo-paquete') {
    // Sin dibujo (se anota): al vender solo el paquete, el elegido dejó de venderse. Se elige otro con los textos de vender
    // desde la ficha; «Regresar» vuelve a la clase llena.
    const t = titulosDeVenta(pv?.puede ?? { vender: true, cortesia: false }, alumna.name);
    encabezado = <CambiaEncabezado icono={null} titulo={t.paquete} sinSalida={conX} />;
    cuerpo = (
      <CuerpoHojaD33
        error={error}
        botones={
          <BotonesHoja
            principal={
              <Button onClick={() => ir('solo')} disabled={!p}>
                {p ? t.seguir : 'Elige un paquete'}
              </Button>
            }
            secundario={
              <Button variant="outline" onClick={() => ir('llena')}>
                Regresar
              </Button>
            }
          />
        }
      >
        {!pv ? <Forma renglones={3} alto={72} /> : pv.paquetes.length === 0 ? <SinPaquetes /> : <ElegirPaquete paquetes={pv.paquetes} elegido={p?.key ?? null} alElegir={(k) => (setKey(k), setError(null))} />}
      </CuerpoHojaD33>
    );
  } else if (visto === 'solo' && tiene) {
    // «¿Cómo paga …?» con el paquete ya elegido, sin reservar: el botón como al vender desde la ficha («Ya pagó $…», sin
    // «: vender y reservar»); la boleta dice cuándo vence, como la ficha. «Regresar», a la clase llena.
    encabezado = <CambiaEncabezado icono={null} titulo={`¿Cómo paga ${alumna.name}?`} centrado sinSalida={conX} />;
    cuerpo = (
      <PasoPago
        paquete={p!}
        abajo={abajoSoloElPaquete(tiene, p!, hoy)}
        pago={estado}
        alCambiar={(e) => {
          setEstado(e);
          setError(null);
        }}
        puede={pv!.puede}
        error={error}
        guardando={ocupada}
        releyendo={releyendo}
        alRegresar={() => ir('llena')}
        alPagar={() => guardar(true)}
      />
    );
  } else if (visto === 'paquete') {
    encabezado = <CambiaEncabezado icono={null} titulo={`¿Con qué entra ${alumna.name}?`} sinSalida={conX} />;
    cuerpo = (
      <CuerpoHojaD33
        error={error}
        botones={
          <BotonesHoja
            principal={
              <Button onClick={alLugar} disabled={!p}>
                {p ? 'Seguir: su lugar' : 'Elige un paquete'}
              </Button>
            }
            secundario={
              <Button variant="outline" onClick={volver}>
                Regresar
              </Button>
            }
          />
        }
      >
        {punto ? <Puntitos {...punto} /> : null}
        <FilaQuien nombre={completo} detalle="Sin clases" />
        {!pv && lectura?.tipo === 'error' ? (
          <div className="flex flex-col items-center gap-2">
            <p role="alert" className="mece text-center text-[0.875rem] font-medium text-em">
              {lectura.mensaje}
            </p>
            <Button variant="link" onClick={() => setIntento((n) => n + 1)}>
              Intentar de nuevo
            </Button>
          </div>
        ) : !pv ? (
          <Forma renglones={3} alto={72} />
        ) : pv.paquetes.length === 0 ? (
          <SinPaquetes />
        ) : (
          <ElegirPaquete
            paquetes={pv.paquetes}
            elegido={p?.key ?? null}
            alElegir={(k) => {
              setKey(k);
              setError(null);
              setPaso('paquete'); // si se vio este paso porque el del pago dejó de venderse, no salta solo al pago
            }}
          />
        )}
      </CuerpoHojaD33>
    );
  } else if (visto === 'lugar') {
    encabezado = <CambiaEncabezado icono={null} titulo="¿En qué lugar?" sinSalida={conX} />;
    cuerpo = (
      <CuerpoHojaD33
        // Sin «Le avisamos a … en su app y por correo.» (decidido por el usuario el 2026-12-12, tareas 13 y 14): sin renglón de apoyo.
        error={error}
        botones={
          <BotonesHoja
            principal={
              <Button onClick={alPago} disabled={!lugar}>
                Seguir: cómo paga
              </Button>
            }
            secundario={
              <Button variant="outline" onClick={() => ir('paquete')}>
                Regresar
              </Button>
            }
          />
        }
      >
        {/* Como el dibujo: los puntitos, el boleto, quién y los lugares (`pasos2 + bol + ella + lug2`, p6-linea.js:299). La
            prop `boleto` de `CuerpoHojaD33` lo pondría antes de los puntitos (M5). */}
        {punto ? <Puntitos {...punto} /> : null}
        {boleto}
        <FilaQuien nombre={completo} detalle={p ? `Sin clases · ${p.name.toLowerCase()}` : 'Sin clases'} />
        <FiguraLugares
          tamano="grande"
          lugares={lugaresDeClase(clase, lugar)}
          alElegir={(l) => {
            setLugar(l.reformerId);
            setError(null);
          }}
          paraQuien={alumna.name}
          etiqueta={`Los lugares de la clase de ${laHora(clase.time)}`}
        />
      </CuerpoHojaD33>
    );
  } else {
    // visto === 'pago' (con paquete, lectura y lugar: si no, se ve otro paso). `PasoPago` es el de la tarea 4: con
    // `guardando`, las formas, los montos y la cortesía van apagados, «Regresar» no sale y el botón dice «Un momento…».
    encabezado = <CambiaEncabezado icono={null} titulo={`¿Cómo paga ${alumna.name}?`} centrado sinSalida={conX} />;
    cuerpo = (
      <PasoPago
        paquete={p!}
        abajo={abajoDeLaClase(clase, numero ?? 0, hoy)}
        pago={estado}
        alCambiar={(e) => {
          setEstado(e);
          setError(null);
        }}
        puede={pv!.puede}
        error={error}
        guardando={ocupada}
        releyendo={releyendo}
        alRegresar={() => ir('lugar')}
        alPagar={() => guardar()}
        que={QUE_VENDER_Y_RESERVAR}
        arriba={punto ? <Puntitos {...punto} /> : null}
      />
    );
  }

  return (
    <>
      {encabezado}
      {/* El paso cambia dentro de la hoja de reservar, sin que baje y vuelva a subir (spec 3, «Efectos»; A9, cambio 20). */}
      <motion.div ref={caja} key={visto} initial={quieto ? false : { opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.22, ease: CURVA_UI }}>
        {cuerpo}
      </motion.div>
    </>
  );
}
