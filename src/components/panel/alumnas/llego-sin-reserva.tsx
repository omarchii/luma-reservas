'use client';

import { CalendarPlus, Heart, Ticket } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState, useTransition, type ReactNode } from 'react';
import { alumnaPorCorreoAction, fichaAlumnaAction, paquetesParaVenderAction, recibirAlumnaAction } from '@/app/panel/alumnas/actions';
import { claseAction, quedanAction } from '@/app/panel/clases/actions';
import { ElegirPaquete } from '@/components/panel/alumnas/elegir-paquete';
import { CorreoYaEs, DATOS_VACIOS, FilaQuien, PasoDatos, Puntitos, type AlumnaDeAlta, type DatosEscritos } from '@/components/panel/alumnas/pasos-alta';
import { PasoPago, SinPaquetes } from '@/components/panel/alumnas/pasos-venta';
import { useEnDuda, useFocoAlTitulo } from '@/components/panel/alumnas/use-pasos-hoja';
import { BoletoClase } from '@/components/panel/boleto-clase';
import { BuscarAlumnaPaso } from '@/components/panel/buscar-alumna';
import { FiguraLugares } from '@/components/panel/figura-lugares';
import { Forma } from '@/components/panel/forma';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { FilaNueva, PasoSinClases } from '@/components/panel/piezas-reservar';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import { laHora, studioDate } from '@/lib/booking/time';
import { CURVA_UI } from '@/lib/curva';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import type { Quedan } from '@/lib/equipo/reservas';
import type { ParaVender } from '@/lib/equipo/para-vender';
import {
  datosCompletos, guardarLlegada, nuevaApertura, pasosDeLlegada, PIE_SALUD, puntitos, sigueSinMuestra, sinClasesPorSena, sinLaMuestra, type CampoDatos,
  type PasoLlegada,
} from '@/lib/panel/alumnas/alta';
import { PAGO_VACIO, QUE_LLEGO, pagoParaEnviar, type EstadoPago } from '@/lib/panel/alumnas/pago';
import { AvisoVentaGuardada } from '@/components/panel/alumnas/como-paga';
import { abajoDeLaClase, avisoVentaGuardada, esDeLaMuestra, noSePudo, nuevoVentaId, pagoAlEmpezar, paqueteElegido, textoListoRecibida, YA_QUEDO, type AvisoGuardada } from '@/lib/panel/alumnas/venta';
import type { LlegoSinReservaProps } from '@/lib/panel/entradas-alumnas';
import { lugaresDeClase } from '@/lib/panel/lugares';
import { textoFilaSinClases, textoUsa } from '@/lib/panel/quedan';
import { diaDeLaClase, queDijo, textoDelBoton, textoGanado, textoLugares } from '@/lib/panel/reservar';
import type { AlumnaElegida } from '@/lib/panel/ultimas-alumnas';
import { useVentana } from '@/lib/use-ventana';
import { cn } from '@/lib/utils';
import { salvoRedireccion } from '@/lib/panel/sin-sesion';

/*
 * «Llegó sin reserva» (spec 7 y 8; bloque 2, `llegoP`, p2-linea.js:317-331; el pago, `pago6` del bloque 6). Una hoja propia
 * sobre una clase de hoy, sin botón propio: la abre el «Reservar por una alumna» de una clase de hoy que no ha terminado
 * (`ENTRADAS_ALUMNAS.LlegoSinReserva`, tarea 15; D1). D-38: quién, con qué entra, el lugar y cómo paga. Todo se guarda al
 * final en una sola llamada (`recibirAlumnaAction`, una transacción). El dinero, la hora (`llegada`) y la venta pendiente
 * por persona están en `guardarLlegada` (`alta.ts`); aquí solo se pinta lo que dice.
 */

/**
 * `noSirve`: ya tiene un paquete que hoy no le sirve y una venta tampoco le serviría (caso 11 del dinero, opción A, aprobado el
 * 2026-12-12): no se le vende; el paso `no-sirve` dice por qué en su renglón (`textoFilaSinClases`) y deja elegir a otra.
 */
type NoSirve = Extract<Quedan, { tipo: 'sin-clases' }>;
type Quien = { tipo: 'nueva' } | { tipo: 'existe'; alumna: AlumnaElegida; sinClases: boolean; noSirve?: NoSirve | null };
type Paso = 'buscar' | 'no-sirve' | PasoLlegada;
type Errores = Partial<Record<CampoDatos, string>>;

/** El de «Reservar por una alumna» (A8). Solo en el primer paso de la hoja (respuesta 5 del usuario, D-33). */
const ICONO = <CalendarPlus />;
const TITULO = 'Reservar por una alumna';

/** Cada apertura empieza de cero (`vez`): sus ids, lo elegido y lo escrito. */
export function LlegoSinReserva({ open, onOpenChange, clase, alTerminar }: LlegoSinReservaProps) {
  const [vez, setVez] = useState(0);
  const [antes, setAntes] = useState(open);
  if (open !== antes) {
    setAntes(open);
    if (open) setVez((v) => v + 1);
  }
  return (
    <HojaD33 open={open} onOpenChange={onOpenChange} icono={ICONO} titulo={TITULO} alta sinSalida botones={null}>
      <PasosLlegada key={vez} clase={clase} alTerminar={alTerminar} cerrar={() => onOpenChange(false)} />
    </HojaD33>
  );
}

/**
 * Los pasos dentro de la hoja (D-38). `paraVender`: solo pruebas (lo ya leído; el render estático no corre efectos).
 */
export function PasosLlegada({ clase: inicial, cerrar, alTerminar, paraVender }: { clase: ClaseEquipo; cerrar: () => void; alTerminar?: () => void; paraVender?: ParaVender }) {
  const router = useRouter();
  const quieto = useReducedMotion();
  // «¿Quién es?» alta solo en celular, como el dibujo (`b1-alta` lo pisa `.pc .d-dlg.b1-h{min-height:0}`, p1-linea.css:20-21),
  // igual que «Alumna nueva» (tarea 9): desde 600 (ventana, D-66) mide lo que su contenido (el usuario, 2026-12-13).
  const ventana = useVentana();
  // Los ids de esta apertura, uno por persona (`Apertura`, alta.ts; como el alta de la 9): la primera con el nacido al montar,
  // cada persona nueva con uno nuevo. Al guardar se usa el de una llegada que quedó en duda en esta clase para la misma persona.
  const [apertura] = useState(() => nuevaApertura({ ventaId: nuevoVentaId() }, () => ({ ventaId: nuevoVentaId() })));
  const idYaEs = useId();
  const [hoy] = useState(() => studioDate(new Date()));
  const [clase, setClase] = useState(inicial);
  const [paso, setPaso] = useState<Paso>('buscar');
  const [quien, setQuien] = useState<Quien | null>(null);
  const [datos, setDatos] = useState<DatosEscritos>(DATOS_VACIOS);
  const [errores, setErrores] = useState<Errores>({});
  const [yaEs, setYaEs] = useState<AlumnaDeAlta | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [lugar, setLugar] = useState<string | null>(null);
  const [estado, setEstado] = useState<EstadoPago>(PAGO_VACIO);
  const [error, setError] = useState<string | null>(null);
  // Ya había quedado con otra forma de pago (caso 15): la hoja se queda y avisa con cuál; la boleta, la de esa llegada.
  const [guardada, setGuardada] = useState<{ aviso: AvisoGuardada; nombre: string; abajo: string } | null>(null);
  const [intento, setIntento] = useState(0);
  const [sinMuestra, setSinMuestra] = useState(false);
  const [ocupada, empezar] = useTransition();
  const enviando = useRef(false); // el doble toque, antes de que el botón se apague (como la 4)

  // La red se cayó al guardar (o el servidor tronó) y no se sabe qué quedó: al cerrar la hoja se vuelve a leer la clase. Si
  // la falla llega con la hoja ya cerrada, de una vez (como la 9).
  const { quedoEnDuda, seSupo } = useEnDuda(); // use-pasos-hoja.ts

  const studentId = quien?.tipo === 'existe' ? quien.alumna.id : null;
  const deQuien = studentId ?? 'nueva';
  const lectura = useLectura(`llego|${deQuien}|${intento}`, () => paquetesParaVenderAction(studentId));
  // Lo último leído se queda mientras se vuelve a leer para la misma persona (con `pideReleer`): lo elegido y los montos no
  // se pierden. Lo leído para otra persona no se enseña como suyo (la muestra que ya tomó saldría encendida); los permisos
  // (`puede`) son de quien usa el panel y sirven de cualquier lectura.
  const [leido, setLeido] = useState<{ de: string; datos: ParaVender } | null>(paraVender ? { de: 'nueva', datos: paraVender } : null);
  if (lectura?.tipo === 'lista' && lectura.datos !== leido?.datos) setLeido({ de: deQuien, datos: lectura.datos });
  const pv = leido?.de === deQuien ? leido.datos : null;
  const permisos = leido?.datos.puede ?? null;
  const releyendo = lectura?.tipo === 'cargando' && pv !== null;
  // La muestra que el servidor no le dio a la nueva se apaga aquí (M8): la nueva no tiene id.
  const paquetes = pv ? (sinMuestra && quien?.tipo === 'nueva' ? sinLaMuestra(pv.paquetes) : pv.paquetes) : [];
  // Al abrir, el recomendado, mientras no haya otro elegido (como la 4 y el dibujo, `S.ui.pk`; 7e). Se fija al salir del paso
  // del paquete (`alLugar`): volver a leer ya no lo cambia (I1).
  const p = pv ? paqueteElegido(paquetes, key ?? paquetes.find((x) => x.recommended)?.key ?? null) : null;
  const pasos = quien ? pasosDeLlegada(quien.tipo === 'nueva' ? 'nueva' : quien.sinClases ? 'sin-clases' : 'con-clases') : [];
  const visto: Paso = paso === 'pago' && pv && !p ? 'paquete' : paso; // el paquete dejó de venderse, o la muestra se apagó
  const punto = visto === 'buscar' || visto === 'no-sirve' ? null : puntitos(pasos, visto);
  const nombre = quien?.tipo === 'existe' ? quien.alumna.name : datos.name.trim();
  const completo = quien?.tipo === 'existe' ? `${quien.alumna.name} ${quien.alumna.lastName}`.trim() : `${datos.name.trim()} ${datos.lastName.trim()}`;
  const numero = clase.lugares.find((l) => l.reformer.id === lugar)?.reformer.number ?? null;
  const cobra = pasos.includes('pago');
  // Entra con una clase de su paquete: «Usa 1 clase…», como Reservarle (decidido por el usuario el 2026-12-12, tareas 13 y
  // 14; sin «Le avisamos…»). Se pide al llegar al lugar, para el día de la clase; el Ilimitado no lo dice (`textoUsa`).
  const conSuPaquete = quien?.tipo === 'existe' && !quien.sinClases;
  const leQuedan = useLectura(conSuPaquete && visto === 'lugar' ? `quedan|${studentId}|${clase.localDate}` : null, () => quedanAction({ ids: [studentId!], fecha: clase.localDate }));
  const quedan = studentId && leQuedan?.tipo === 'lista' ? leQuedan.datos[studentId] : undefined;
  const usa = conSuPaquete && quedan ? textoUsa(quedan) : null;

  // Al cambiar de paso, el botón que se tocó desaparece: el foco va al título de la hoja (como la 9). Al abrir, no: ahí lo
  // pone la `Sheet`.
  const caja = useFocoAlTitulo(visto); // use-pasos-hoja.ts

  const ir = (a: Paso) => {
    setError(null);
    setPaso(a);
  };
  // Al cambiar de persona, cómo paga vuelve al de siempre: lo escrito para una no pasa a la siguiente (revisión de la 13).
  const otraAlumna = () => {
    setQuien(null);
    setLugar(null);
    setEstado(PAGO_VACIO);
    ir('buscar');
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

  /** Lo que le queda para la clase (`quedanAction`): si la venta no le serviría, con su motivo; si no, o sin red, null. */
  const queNoSirve = async (id: string): Promise<NoSirve | null> => {
    const r = await quedanAction({ ids: [id], fecha: clase.localDate }).catch(salvoRedireccion(() => null));
    const q = r?.ok ? r.data[id] : undefined;
    return q?.tipo === 'sin-clases' && q.ventaNoSirve ? q : null;
  };
  const elegir = (a: AlumnaElegida) => {
    if (ocupada) return; // una lectura a la vez: si se toca otra, no gana la que termine al último (M2)
    empezar(async () => {
      const f = await fichaAlumnaAction(a.id).catch(salvoRedireccion(() => null));
      // Si hoy no le sirve su paquete y una venta tampoco (caso 11 del dinero), no entra: ni el paquete ni el lugar. Si esta
      // lectura falla, se sigue como antes: el servidor no vende si no le sirve (`recibirAlumna`) y lo dice al guardar.
      const noSirve = await queNoSirve(a.id);
      const sinClases = !!(f?.ok && sinClasesPorSena(f.data.sena));
      setQuien({ tipo: 'existe', alumna: a, sinClases, noSirve });
      setKey(null);
      setEstado(PAGO_VACIO);
      setSinMuestra(false);
      setLugar(null);
      ir(noSirve ? 'no-sirve' : sinClases ? 'paquete' : 'lugar');
    });
  };
  const nueva = () => {
    setQuien({ tipo: 'nueva' });
    setKey(null);
    setEstado(PAGO_VACIO);
    setLugar(null);
    ir('datos');
  };

  const seguirDatos = () => {
    if (!datosCompletos(datos) || ocupada) return;
    setErrores({});
    setYaEs(null);
    setError(null);
    empezar(async () => {
      // Si esta lectura falla, se deja seguir: el servidor lo vuelve a revisar al guardar (campo `email`).
      const r = await alumnaPorCorreoAction(datos.email.trim()).catch(salvoRedireccion(() => null));
      if (r?.ok && r.data) {
        setYaEs(r.data);
        setErrores({ email: '' });
        return;
      }
      setPaso('paquete');
    });
  };

  // Manda una vez; quien la llama ya tiene `enviando` puesto (el doble toque).
  const mandar = async () => {
    if (!quien || !lugar) return;
    const conPaquete = cobra && p ? { p, estado } : null;
    if (cobra && !conPaquete) return; // nunca una venta sin paquete
    const g = await guardarLlegada(
      { clase, reformerId: lugar, quien: quien.tipo === 'nueva' ? { tipo: 'nueva', datos } : { tipo: 'existe', studentId: quien.alumna.id } },
      apertura,
      conPaquete,
      recibirAlumnaAction,
    );
    if (!g) return; // el pago no cuadra: nada salió (el botón ya va apagado)
    const { vuelta: v, campo } = g;
    switch (v.tipo) {
      case 'bien':
        seSupo(); // la acción ya volvió a leer el panel (`revalidatePath`)
        // El del dibujo, sin el paquete (p2-linea.js:322): «Listo. Marisol quedó en el lugar 4 de las 10:00 AM.» (M9).
        avisarListo(textoListoRecibida(nombre, null, v.data.reformerNumber, clase.time));
        alTerminar?.();
        cerrar();
        return;
      case 'ya-quedo': {
        // Ya había quedado (la respuesta de antes se perdió y luego cambió algo): se vuelve a leer la clase y se dice, sin el
        // texto del servidor, que habla de «Vender paquete» (respuesta 2 del usuario). Si cambió la forma de pago, la hoja se
        // queda y dice con cuál quedó (caso 15).
        seSupo();
        router.refresh();
        const aviso = conPaquete ? avisoVentaGuardada(v.guardada, pagoParaEnviar(conPaquete.estado, conPaquete.p.priceCents) ?? { cortesia: true }) : null;
        if (aviso && conPaquete) {
          alTerminar?.();
          setGuardada({ aviso, nombre: conPaquete.p.name, abajo: abajoDeLaClase(clase, v.guardada?.lugar ?? numero ?? 0, hoy) });
          return;
        }
        avisarListo(YA_QUEDO);
        alTerminar?.();
        cerrar();
        return;
      }
      case 'releer':
        if (esDeLaMuestra(v.mensaje) && quien.tipo === 'nueva') {
          setSinMuestra(true); // volver a leer con `null` la daría encendida (M8)
          setPaso('paquete');
        } else setIntento((n) => n + 1); // como la tarea 4: se queda con lo elegido y los montos
        setError(v.mensaje);
        return;
      case 'sin-respuesta':
        quedoEnDuda();
        setError(v.mensaje ?? noSePudo('reservar'));
        return;
      case 'error': {
        if (campo && quien.tipo === 'nueva') {
          setErrores({ [campo]: v.mensaje });
          setPaso('datos');
          return;
        }
        const q = queDijo(v.mensaje);
        if (q === 'ganado' || q === 'llena') {
          // Si la red se cae aquí, se queda la clase de antes: un rechazo dentro de la transición tiraría la hoja (M1).
          const nuevaClase = await claseAction(clase.id).catch(salvoRedireccion(() => null));
          if (nuevaClase?.ok) setClase(nuevaClase.data);
          setLugar(null);
          setPaso('lugar');
          setError(q === 'ganado' && numero !== null ? textoGanado(numero) : v.mensaje);
          return;
        }
        if (q === 'sin-clases' && quien.tipo === 'existe') {
          // Su paquete no le sirve hoy y una venta tampoco (cambió con la hoja abierta): el paso que lo dice (caso 11).
          const noSirve = await queNoSirve(quien.alumna.id);
          if (noSirve) {
            setQuien({ ...quien, sinClases: true, noSirve });
            ir('no-sirve');
            return;
          }
        }
        if (q === 'sin-clases' && quien.tipo === 'existe' && !cobra) {
          // La seña no lo dijo: entra por el paquete, con su lugar, y el error dice por qué cambió de paso (M4).
          setQuien({ ...quien, sinClases: true });
          setPaso('paquete');
          setError(v.mensaje);
          return;
        }
        setError(v.mensaje);
        return;
      }
    }
  };
  const guardar = () => {
    if (!quien || !lugar || ocupada || releyendo || enviando.current) return;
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

  // Los pasos con «Regresar» (¿Quién es?, ¿Con qué entra?, ¿En qué lugar?, ¿Cómo paga?) llevan también la ✕ (D-69; crítica 1,
  // 2026-12-15); mientras lee o guarda, sin ✕ (`Sheet`, `sinSalida`), como «Regresar», que tampoco sale.
  const conX = !ocupada;
  let encabezado: ReactNode;
  let cuerpo: ReactNode;
  if (guardada) {
    // Ya había quedado con otra forma de pago (caso 15): el aviso pone su encabezado (con la ✕) y no trae botón.
    encabezado = null;
    cuerpo = <AvisoVentaGuardada {...guardada} />;
  } else if (visto === 'buscar') {
    const conAlta = !!permisos && permisos.alta && (permisos.vender || permisos.cortesia);
    encabezado = <CambiaEncabezado icono={ICONO} titulo={TITULO} alta />;
    cuerpo = (
      <CuerpoHojaD33 boleto={boleto} error={error} botones={null}>
        {/* Mientras se lee la ficha de la que se tocó, la lista no recibe otro toque (M2). `contents`: no cambia cómo crece. */}
        <div aria-busy={ocupada || undefined} className={cn('contents', ocupada && 'pointer-events-none')}>
          <BuscarAlumnaPaso alElegir={elegir} pie={conAlta ? <FilaNueva alTocar={nueva} /> : undefined} />
        </div>
      </CuerpoHojaD33>
    );
  } else if (visto === 'datos') {
    encabezado = <CambiaEncabezado icono={null} titulo="¿Quién es?" alta={ventana !== true} sinSalida={conX} />;
    cuerpo = (
      <CuerpoHojaD33
        apoyo={yaEs || Object.keys(errores).length > 0 ? [] : [<Pie key="salud" icono={<Heart />}>{PIE_SALUD}</Pie>]}
        error={error}
        botones={
          <BotonesHoja
            principal={
              <Button onClick={seguirDatos} disabled={!datosCompletos(datos) || yaEs !== null} loading={ocupada}>
                Seguir: su paquete
              </Button>
            }
            secundario={
              <Button variant="outline" onClick={otraAlumna} disabled={ocupada}>
                Regresar
              </Button>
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
        {/* Sin `alAbrir`: la liga lleva a su ficha en Alumnas y la hoja se va con la página (M13). */}
        {yaEs ? <CorreoYaEs id={idYaEs} alumna={yaEs} /> : null}
      </CuerpoHojaD33>
    );
  } else if (visto === 'no-sirve' && quien?.tipo === 'existe') {
    // Caso 11 del dinero (opción A, aprobado el 2026-12-12): el mismo paso de «Reservar por una alumna», sin la venta. Con el
    // ícono y el título de la hoja, como el dibujo; su renglón, «Sin clases para este día».
    encabezado = <CambiaEncabezado icono={ICONO} titulo={TITULO} />;
    cuerpo = (
      <CuerpoHojaD33 boleto={boleto} botones={null}>
        {/* Su renglón dice por qué no entra (crítica 1, 2026-12-15; `textoFilaSinClases`): el aviso, sin renglón aparte. */}
        <FilaQuien nombre={completo} detalle={quien.noSirve ? textoFilaSinClases(quien.noSirve) : undefined} />
        <PasoSinClases conVender={false} alVender={() => {}} alOtra={otraAlumna} />
      </CuerpoHojaD33>
    );
  } else if (visto === 'paquete' && permisos && !permisos.vender && !permisos.cortesia) {
    // Sin vender ni cortesía (un puesto hecho a mano), no hay paquete que darle: el tropiezo de A8 (`PasoSinClases` con
    // `conVender={false}`), de `piezas-reservar.tsx`, como lo pinta A8; de `hoja-reservar.tsx` cerraría un ciclo (M3).
    encabezado = <CambiaEncabezado icono={null} titulo={TITULO} />;
    cuerpo = (
      <CuerpoHojaD33 boleto={boleto} botones={null}>
        <FilaQuien nombre={completo} />
        <PasoSinClases conVender={false} alVender={() => {}} alOtra={otraAlumna} />
      </CuerpoHojaD33>
    );
  } else if (visto === 'paquete') {
    encabezado = <CambiaEncabezado icono={null} titulo="¿Con qué entra?" sinSalida={conX} />;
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
              <Button variant="outline" onClick={() => (quien?.tipo === 'nueva' ? ir('datos') : otraAlumna())}>
                Regresar
              </Button>
            }
          />
        }
      >
        {punto ? <Puntitos {...punto} /> : null}
        <FilaQuien nombre={completo} detalle={quien?.tipo === 'nueva' ? 'Alumna nueva' : 'Sin clases'} />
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
        ) : paquetes.length === 0 ? (
          <SinPaquetes />
        ) : (
          <ElegirPaquete
            paquetes={paquetes}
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
    // Su paquete solo si se le vende (con clases no compra nada: I4); sin detalle, `FilaQuien` pinta solo su nombre.
    const detalle = [quien?.tipo === 'nueva' ? 'Alumna nueva' : quien?.sinClases ? 'Sin clases' : '', cobra && p ? p.name.toLowerCase() : ''].filter(Boolean).join(' · ');
    encabezado = <CambiaEncabezado icono={null} titulo={cobra ? '¿En qué lugar?' : TITULO} sinSalida={conX} />;
    cuerpo = (
      <CuerpoHojaD33
        apoyo={usa ? [<Pie key="usa" icono={<Ticket />}>{usa}</Pie>] : []}
        error={error}
        botones={
          <BotonesHoja
            principal={
              cobra ? (
                <Button onClick={alPago} disabled={!lugar}>
                  Seguir: cómo paga
                </Button>
              ) : (
                <Button onClick={guardar} disabled={!lugar} loading={ocupada}>
                  {textoDelBoton({ cambiar: false, guardando: ocupada, numero })}
                </Button>
              )
            }
            secundario={
              ocupada ? undefined : (
                <Button variant="outline" onClick={() => (cobra ? ir('paquete') : otraAlumna())}>
                  Regresar
                </Button>
              )
            }
          />
        }
      >
        {/* Como el dibujo: los puntitos, el boleto, quién y los lugares (`pasos2 + bol + ella + lug2`, p2-linea.js:327). La
            prop `boleto` de `CuerpoHojaD33` lo pondría antes de los puntitos (M5). */}
        {punto ? <Puntitos {...punto} /> : null}
        {boleto}
        <FilaQuien nombre={completo} detalle={detalle} />
        <FiguraLugares
          tamano="grande"
          lugares={lugaresDeClase(clase, lugar)}
          alElegir={(l) => {
            if (ocupada) return; // mientras guarda, el lugar no se cambia
            setLugar(l.reformerId);
            setError(null);
          }}
          paraQuien={nombre}
          etiqueta={`Los lugares de la clase de ${laHora(clase.time)}`}
        />
      </CuerpoHojaD33>
    );
  } else {
    // visto === 'pago' (con paquete y lectura: si no, se ve el paso del paquete). `PasoPago` es el de la tarea 4: con
    // `guardando`, las formas, los montos y la cortesía van apagados y «Regresar» no sale.
    encabezado = <CambiaEncabezado icono={null} titulo={`¿Cómo paga ${nombre}?`} centrado sinSalida={conX} />;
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
        guardandoTexto="Reservando…"
        releyendo={releyendo}
        alRegresar={() => ir('lugar')}
        alPagar={guardar}
        que={QUE_LLEGO}
        arriba={punto ? <Puntitos {...punto} /> : null}
      />
    );
  }

  return (
    <>
      {encabezado}
      {/* El paso cambia dentro de la hoja, sin volver a subirla (spec 3, «Efectos»), como «Alumna nueva». */}
      <motion.div ref={caja} key={visto} initial={quieto ? false : { opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.22, ease: CURVA_UI }}>
        {cuerpo}
      </motion.div>
    </>
  );
}
