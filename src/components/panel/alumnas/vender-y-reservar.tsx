'use client';

import { Bell, Users } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useRef, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { paquetesParaVenderAction, recibirAlumnaAction } from '@/app/panel/alumnas/actions';
import { claseAction } from '@/app/panel/clases/actions';
import { ElegirPaquete } from '@/components/panel/alumnas/elegir-paquete';
import { FilaQuien, Puntitos } from '@/components/panel/alumnas/pasos-alta';
import { PasoPago, SinPaquetes } from '@/components/panel/alumnas/pasos-venta';
import { useEnDuda, useFocoAlTitulo } from '@/components/panel/alumnas/use-pasos-hoja';
import { BoletoClase } from '@/components/panel/boleto-clase';
import { FiguraLugares } from '@/components/panel/figura-lugares';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, Pie, Tropiezo } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import { laHora, studioDate } from '@/lib/booking/time';
import { CURVA_UI } from '@/lib/curva';
import type { ParaVender } from '@/lib/equipo/para-vender';
import { guardarVenderYReservar, nuevaApertura, puntitos } from '@/lib/panel/alumnas/alta';
import { PAGO_VACIO, QUE_VENDER_Y_RESERVAR, type EstadoPago } from '@/lib/panel/alumnas/pago';
import { abajoDeLaClase, esDeLaMuestra, noSePudo, nuevoVentaId, pagoAlEmpezar, paqueteElegido, textoListoRecibida, YA_QUEDO } from '@/lib/panel/alumnas/venta';
import type { VenderYReservarProps } from '@/lib/panel/entradas-alumnas';
import { lugaresDeClase } from '@/lib/panel/lugares';
import { diaDeLaClase, hayLugarLibre, queDijo, textoGanado, textoLugares } from '@/lib/panel/reservar';

/*
 * «Venderle un paquete» dentro de reservar (spec 6.2; bloque 6, `vender6`, p6-linea.js:286-305; el pago, `pago6h`). La pinta
 * `PasosReservar` en lugar de sus pasos, dentro de la misma hoja (cambio 6 de Hoy y Clases): qué paquete, en qué lugar y cómo
 * paga. Todo se guarda al final en una sola llamada (`recibirAlumnaAction`, una transacción: las dos cosas o ninguna). El
 * dinero y la venta pendiente (llave `vender-y-reservar:${studentId}:${classId}`) están en `guardarVenderYReservar`
 * (`alta.ts`); aquí solo se pinta lo que dice. Sin ícono en ninguno de sus pasos (el primero de la hoja es el de reservar;
 * respuesta 5 del usuario, D-33). Sin «Deshacer» (spec).
 */

const PASOS = ['paquete', 'lugar', 'pago'] as const;
/** `llena`: la clase se llenó entre los pasos (M7). No lleva puntitos. */
type Paso = (typeof PASOS)[number] | 'llena';

export function VenderYReservar({ alumna, clase: inicial, reformerId, volver, cerrar }: VenderYReservarProps) {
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
  const [ocupada, empezar] = useTransition();
  const enviando = useRef(false); // el doble toque, antes de que el botón se apague (como la 4)
  const { quedoEnDuda, seSupo } = useEnDuda();

  const lectura = useLectura(`vyr|${alumna.id}|${intento}`, () => paquetesParaVenderAction(alumna.id));
  // Lo último leído se queda mientras se vuelve a leer (con `pideReleer`): lo elegido y los montos no se pierden.
  const [pv, setPv] = useState<ParaVender | null>(null);
  if (lectura?.tipo === 'lista' && lectura.datos !== pv) setPv(lectura.datos);
  const releyendo = lectura?.tipo === 'cargando' && pv !== null;
  // Al abrir, el recomendado, mientras no haya otro elegido (como la 4 y el dibujo, `S.ui.pk`; 7e). Se fija al salir del
  // paso del paquete (`alLugar`): volver a leer ya no lo cambia (I1). La muestra que ya tomó sale apagada (`yaLaTomo`).
  const p = pv ? paqueteElegido(pv.paquetes, key ?? pv.paquetes.find((x) => x.recommended)?.key ?? null) : null;
  // El paquete dejó de venderse (o era la muestra ya tomada): el paso del paquete. Sin lugar (lo ganó alguien), el del
  // lugar: el pago siempre lo tiene.
  const visto: Paso = paso === 'llena' ? 'llena' : paso !== 'paquete' && pv && !p ? 'paquete' : paso === 'pago' && !lugar ? 'lugar' : paso;
  const punto = visto === 'llena' ? null : puntitos(PASOS, visto);
  const completo = `${alumna.name} ${alumna.lastName}`.trim();
  const numero = clase.lugares.find((l) => l.reformer.id === lugar)?.reformer.number ?? null;
  const caja = useFocoAlTitulo(visto);

  const ir = (a: Paso) => {
    setError(null);
    setPaso(a);
  };
  // Al salir del paso del paquete, lo elegido se fija, también el recomendado que nadie tocó (I1).
  const alLugar = () => {
    if (!p) return;
    setKey(p.key);
    ir('lugar');
  };
  // Con solo cortesía (sin `paquetes.vender`), «¿Cómo paga?» empieza en cortesía y sin las formas, como la tarea 4.
  const alPago = () => {
    if (!lugar) return;
    if (pv && !pv.puede.vender) setEstado(pagoAlEmpezar(pv.puede));
    ir('pago');
  };

  // Manda una vez; quien la llama ya tiene `enviando` puesto (el doble toque).
  const mandar = async () => {
    if (!p || !lugar) return;
    const v = await guardarVenderYReservar({ classId: clase.id, reformerId: lugar, studentId: alumna.id }, apertura, { p, estado }, recibirAlumnaAction);
    if (!v) return; // el pago no cuadra: nada salió (el botón ya va apagado)
    switch (v.tipo) {
      case 'bien':
        seSupo(); // la acción ya volvió a leer el panel (`revalidatePath`)
        // «Listo. Regina tiene un paquete de 12 clases y quedó en el lugar 4 de las 10:00 AM.», con el lugar que dio el servidor.
        avisarListo(textoListoRecibida(alumna.name, p, v.data.reformerNumber, clase.time));
        cerrar();
        return;
      case 'ya-quedo':
        // Ya había quedado (la respuesta de antes se perdió y luego cambió algo): se vuelve a leer la clase y se dice, sin el
        // texto del servidor, que habla de «Vender paquete» (respuesta 2 del usuario).
        seSupo();
        router.refresh();
        avisarListo(YA_QUEDO);
        cerrar();
        return;
      case 'releer':
        // El precio o el paquete cambió, ya no se vende o la muestra ya está tomada: se vuelven a leer sus paquetes, con lo
        // elegido y los montos (la muestra tomada sale apagada y se ve el paso del paquete con el error).
        setIntento((n) => n + 1);
        if (esDeLaMuestra(v.mensaje)) setPaso('paquete');
        setError(v.mensaje);
        return;
      case 'sin-respuesta':
        quedoEnDuda();
        setError(v.mensaje ?? noSePudo('vender ni reservar'));
        return;
      case 'error': {
        const q = queDijo(v.mensaje);
        if (q === 'ganado' || q === 'llena') {
          // Si la red se cae aquí, se queda la clase de antes: un rechazo dentro de la transición tiraría la hoja (M1).
          const nueva = await claseAction(clase.id).catch(() => null);
          const al = nueva?.ok ? nueva.data : clase;
          if (nueva?.ok) setClase(nueva.data);
          setLugar(null);
          if (!hayLugarLibre(al)) {
            ir('llena'); // aquí no se elige otra clase (M7)
            return;
          }
          setPaso('lugar');
          // Llena y con lugar otra vez: la figura al día lo dice (como A8).
          setError(q === 'ganado' && numero !== null ? textoGanado(numero) : null);
          return;
        }
        setError(v.mensaje); // la clase terminó mientras se llenaba la hoja, y los demás: el texto del servidor
        return;
      }
    }
  };
  const guardar = () => {
    if (!p || !lugar || ocupada || releyendo || enviando.current) return;
    enviando.current = true;
    setError(null);
    empezar(async () => {
      try {
        await mandar();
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

  let encabezado: ReactNode;
  let cuerpo: ReactNode;
  if (visto === 'llena') {
    // Sin dibujo: el tropiezo de A8 (`PasoLlena`) con lo que esta entrada sí puede hacer: regresar a reservar, donde se
    // elige a otra alumna (no puede cambiar de clase: A6 no le pasa cómo). Sin «Cerrar» abajo solo para salir (D-67).
    encabezado = <CambiaEncabezado icono={null} titulo="Reservar por una alumna" />;
    cuerpo = (
      <CuerpoHojaD33 boleto={boleto} botones={<BotonesHoja principal={<Button variant="outline" onClick={volver}>Regresar</Button>} />}>
        <FilaQuien nombre={completo} detalle="Sin clases" />
        <Tropiezo icono={<Users />} titulo="Esta clase ya está llena" />
      </CuerpoHojaD33>
    );
  } else if (visto === 'paquete') {
    encabezado = <CambiaEncabezado icono={null} titulo={`¿Con qué entra ${alumna.name}?`} />;
    cuerpo = (
      <CuerpoHojaD33
        error={error}
        botones={
          <BotonesHoja
            principal={
              <Button onClick={alLugar} disabled={!p}>
                Seguir: su lugar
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
    encabezado = <CambiaEncabezado icono={null} titulo="¿En qué lugar?" />;
    cuerpo = (
      <CuerpoHojaD33
        // Le llega a otra persona (D-54; `llegada: false`: el servidor le avisa, M15). Es el único renglón de apoyo de este
        // paso, también en celular (regla firme: uno como máximo).
        apoyo={[
          <Pie key="aviso" icono={<Bell />}>
            Le avisamos a {alumna.name} en su app y por correo.
          </Pie>,
        ]}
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
    encabezado = <CambiaEncabezado icono={null} titulo={`¿Cómo paga ${alumna.name}?`} />;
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
        alPagar={guardar}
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
