import { Suspense } from 'react';
import { db } from '@/db';
import { leerSaludo, type SaludoBase } from '@/lib/equipo/inicio/saludo';
import { runEquipoRead } from '@/lib/equipo/sesion';
import { dosEnPcDe, sinClasesNiAlumnas } from '@/lib/panel/inicio-puesto';
import { cn } from '@/lib/utils';
import { atajosDelPuesto } from './circulos';
import { ErrorDelDia } from './error-del-dia';
import { FormaSeccion } from './formas';
import { HuesosDeHacerAlgo, RenglonesDePuesto } from './inicio-puesto';
import { piezasDe } from './piezas';
import { SaludoDelDia } from './saludo';
import { SeccionCelebrar, SeccionClases, SeccionHacerAlgo, SeccionNumeros, SeccionSeguimiento, SeccionSemana, SeccionTeEsperan, SeccionUltimo, type PropsSeccion } from './secciones';

/**
 * El saludo y las piezas del Inicio. Cada una pide su dato por su lado, carga y falla sola; si falla lo del día (el
 * saludo), sale el error de página.
 *
 * El orden del DOM es el del celular y la tableta (ELECCIONES-P9, vuelta 5), para que el tabulador y el lector de pantalla
 * sigan lo que se ve: «Hacer algo», «Te esperan», lo demás de la izquierda y lo demás de la derecha. Sin `order` ni renglones
 * al revés: es la única forma de acomodarlas, y en computadora la dan los flotantes.
 *
 * Dos columnas (la derecha de 372, `.d-2c`, libre-d.css:59) en computadora y solo si caben: se mira el ancho del contenido
 * y no el de la ventana, porque a 1024 con la letra grande la izquierda se quedaría sin lugar. Se arman con flotantes y no
 * con una rejilla, que amarraría las alturas de una columna con las de la otra. El último grupo NO flota: un flotante no
 * puede empezar más arriba que otro anterior, y quedaría un hueco bajo «Hacer algo» si «Te esperan» es más alta.
 * Cada pieza trae su aire abajo (así, la que no sale no deja hueco) y la caja quita el de la última.
 */
export async function Dia({ yo, now }: { yo: SaludoBase; now: Date }) {
  const r = await runEquipoRead(async (e) => ({ saludo: await leerSaludo(db, e, now), permisos: [...e.permissions], conFicha: e.coachId !== null }));
  if (!r.ok) return <ErrorDelDia yo={yo} />;
  const { saludo, permisos, conFicha } = r.data;
  const suyos = new Set(permisos);
  // Ninguna cuenta queda sin puesto ni se crea un puesto sin permisos (decisión del 2026-12-13), pero a una persona sí se
  // le pueden apagar todos sus permisos a mano: en ese caso, solo el saludo, sin pantalla propia. Sin clases ni alumnas,
  // su propio Inicio (sin Celebrar, Clases ni números).
  if (suyos.size === 0) return <SaludoDelDia saludo={saludo} leido={now.getTime()} />;
  const p: PropsSeccion = { now, quien: saludo.quien, permisos };
  if (sinClasesNiAlumnas(suyos)) {
    const atajos = atajosDelPuesto(suyos, conFicha);
    return (
      <ArmazonDelPuesto
        atajos={atajos}
        saludo={<SaludoDelDia saludo={saludo} leido={now.getTime()} />}
        // Los atajos se pintan con la misma ficha con que se contaron (una sola lectura).
        hacerAlgo={<SeccionHacerAlgo {...p} conFicha={conFicha} />}
        teEsperan={<SeccionTeEsperan {...p} />}
        renglones={<RenglonesDePuesto permisos={permisos} dosEnPc={dosEnPcDe(atajos)} />}
      />
    );
  }
  const sale = piezasDe(saludo.quien, suyos);
  return (
    <div className="@container">
      <div className="flex flex-col gap-3 lg:gap-6">
        <SaludoDelDia saludo={saludo} leido={now.getTime()} />
        <div className="flex flex-col gap-3 lg:gap-6 lg:@min-[43rem]:-mb-6 lg:@min-[43rem]:flow-root">
          {/* «Hacer algo» flota a la derecha y «Te esperan» a la izquierda: las dos empiezan arriba, cada una en su columna. */}
          <Pieza i={1} className="lg:@min-[43rem]:float-right lg:@min-[43rem]:w-[23.25rem]"><SeccionHacerAlgo {...p} /></Pieza>
          <Pieza i={2} className={IZQUIERDA}><SeccionTeEsperan {...p} /></Pieza>
          <div className={cn('contents lg:@min-[43rem]:block', IZQUIERDA)}>
            {sale.celebrar && <Pieza i={3}><SeccionCelebrar {...p} /></Pieza>}
            {sale.clases && <Pieza i={4}><SeccionClases {...p} /></Pieza>}
          </div>
          <div className="contents lg:@min-[43rem]:clear-right lg:@min-[43rem]:ml-[calc(100%-23.25rem)] lg:@min-[43rem]:flow-root">
            {sale.seguimiento && <Pieza i={4}><SeccionSeguimiento {...p} /></Pieza>}
            {sale.numeros && <Pieza i={4}><SeccionNumeros {...p} /></Pieza>}
            {sale.semana && <Pieza i={4}><SeccionSemana {...p} /></Pieza>}
            {sale.ultimo && <Pieza i={4} className="max-lg:hidden"><SeccionUltimo {...p} /></Pieza>}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * El Inicio de un puesto sin clases ni alumnas (spec 5.3; dibujos `iniciop` y bloque 13). En celular y tableta, una columna en
 * el orden de los otros Inicios (ELECCIONES-P9): «Hacer algo», «Te esperan» (solo con tarjetas) y «Tu página». En computadora,
 * las dos columnas de `.d-2c` (libre-d.css:59, 24 entre ellas): a la izquierda «Hacer algo» en su tarjeta, con «Te esperan»
 * debajo; a la derecha, de 372, «Tu página». Solo si caben por el ancho del contenido, como en el de siempre: con cuatro
 * atajos o más hace falta más (51.75rem), y a 1024 con el menú abierto «Tu página» baja (parte 13). Sin atajos no hay columnas:
 * «Te esperan» y «Tu página» a todo lo ancho (parte 11). La misma forma la usan su cargando y el muestrario.
 *
 * Con tres atajos o menos, si la columna izquierda mide menos de 400 (el contenedor, menos de 796: a 1024 con el menú abierto),
 * «Te esperan» sale de su columna y va debajo de las dos, a 24 y a todo lo ancho, completa como a 1280; arriba, «Hacer algo» y
 * «Tu página» del mismo alto (bloque 13, vuelta 2, parte 16, salida «ancho», aprobada el 2026-12-13; p13-faltantes.css:89-92).
 * La columna izquierda se vuelve `contents` y las tres piezas se acomodan en la misma rejilla.
 */
export function ArmazonDelPuesto({ atajos, saludo, hacerAlgo, teEsperan, renglones }: { atajos: number; saludo: React.ReactNode; hacerAlgo: React.ReactNode; teEsperan: React.ReactNode; renglones: React.ReactNode }) {
  // Con tres atajos o menos van en dos columnas que pueden quedar angostas (`DOS_COLUMNAS`).
  const pareja = atajos > 0 && atajos <= 3;
  // Sin tarjetas, «Te esperan» deja su caja vacía (la hoja sigue montada, en su portal): no ocupa lugar.
  const te = (
    // Mientras lee, sin forma: casi siempre no trae nada y la página brincaría. «Esta parte no cargó.», en computadora, con 8
    // arriba y nada abajo (`.pn.pc .p13-lp`, p13-faltantes.css:67), y no los de `.p9-lp` del Inicio de siempre: los 16 de
    // `Marco` menos 8 (tarjeta de 124, medida en el dibujo de la parte 16).
    <Pieza
      i={2}
      espera={null}
      te
      className={cn(SIN_AIRE, pareja && TE_ABAJO, 'has-[>[data-te-esperan]:empty]:hidden lg:[&_div:has(>[role=alert])]:-mt-2 lg:[&_div:has(>[role=alert])]:mb-0')}
    >
      {teEsperan}
    </Pieza>
  );
  const abajo = (
    <div className={cn('rise min-w-0', pareja && TU_PAGINA_ARRIBA)} style={{ '--i': 3 } as React.CSSProperties}>
      {renglones}
    </div>
  );
  return (
    <div className="@container">
      <div className="flex flex-col gap-3 lg:gap-6">
        {saludo}
        {atajos === 0 ? (
          <div className="flex flex-col gap-3 lg:gap-6">
            {te}
            {abajo}
          </div>
        ) : (
          <div className={atajos > 3 ? DOS_COLUMNAS_MUCHOS : DOS_COLUMNAS}>
            <div className={cn('flex min-w-0 flex-col gap-3 lg:gap-6', pareja && IZQUIERDA_SE_ABRE)}>
              <Pieza i={1} className={cn(SIN_AIRE, pareja && HACER_ARRIBA)} espera={<HuesosDeHacerAlgo atajos={atajos} />}>
                {hacerAlgo}
              </Pieza>
              {te}
            </div>
            {abajo}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Las dos columnas, por el ancho del contenido (el mismo que `Dia`). Con cuatro atajos, 51.75rem: por debajo, los cuatro (4 × 84
 * y 3 × 16) no caben en la tarjeta de la izquierda y «Mi perfil» bajaría sola. Escritas enteras: Tailwind las lee así.
 */
const DOS_COLUMNAS =
  'flex flex-col gap-3 lg:gap-6 lg:@min-[43rem]:grid lg:@min-[43rem]:grid-cols-[minmax(0,1fr)_23.25rem] lg:@min-[43rem]:items-start lg:@min-[43rem]:@max-[49.75rem]:has-[[data-pieza-te]_section]:items-stretch';
const DOS_COLUMNAS_MUCHOS = 'flex flex-col gap-3 lg:gap-6 lg:@min-[51.75rem]:grid lg:@min-[51.75rem]:grid-cols-[minmax(0,1fr)_23.25rem] lg:@min-[51.75rem]:items-start';
/**
 * Con la columna izquierda angosta (`@container (max-width:795px)`, de 688 a 795 de contenedor): la columna se abre
 * (`contents`), «Hacer algo» y «Tu página» van en el primer renglón de la rejilla y «Te esperan» en el segundo, de orilla a
 * orilla (`grid-column: 1 / -1`), a los 24 de la rejilla. Solo si «Te esperan» enseña algo (tarjetas o «Esta parte no cargó.»,
 * las dos con su `section`), las dos de arriba miden lo mismo (`align-items: stretch`; `.p13-par`, css:90-91), con lo suyo
 * arriba; si no, como siempre, y el cargando (sin «Te esperan») no cambia de forma.
 */
const IZQUIERDA_SE_ABRE = 'lg:@min-[43rem]:@max-[49.75rem]:contents';
const HACER_ARRIBA =
  'lg:@min-[43rem]:@max-[49.75rem]:col-start-1 lg:@min-[43rem]:@max-[49.75rem]:row-start-1 lg:@min-[43rem]:@max-[49.75rem]:flex lg:@min-[43rem]:@max-[49.75rem]:flex-col lg:@min-[43rem]:@max-[49.75rem]:[&>section]:flex-1';
const TU_PAGINA_ARRIBA =
  'lg:@min-[43rem]:@max-[49.75rem]:col-start-2 lg:@min-[43rem]:@max-[49.75rem]:row-start-1 lg:@min-[43rem]:@max-[49.75rem]:flex lg:@min-[43rem]:@max-[49.75rem]:flex-col lg:@min-[43rem]:@max-[49.75rem]:[&>*]:flex-1 lg:@min-[43rem]:@max-[49.75rem]:[&>section>ul]:flex-1 lg:@min-[43rem]:@max-[49.75rem]:[&_ul]:content-start';
const TE_ABAJO = 'lg:@min-[43rem]:@max-[49.75rem]:col-span-full lg:@min-[43rem]:@max-[49.75rem]:row-start-2';
/** Aquí el aire entre piezas lo da la columna, no cada pieza. */
const SIN_AIRE = 'lg:@min-[43rem]:mb-0';

/** La columna izquierda: lo que deja la derecha (23.25rem) y el aire entre las dos (1.5rem). */
const IZQUIERDA = 'lg:@min-[43rem]:float-left lg:@min-[43rem]:clear-left lg:@min-[43rem]:w-[calc(100%-24.75rem)]';

/** El lugar de una pieza: entra suave (`.rise`, `i` es su turno), trae su propia forma de cargando y, si no tiene nada que enseñar, no deja hueco. */
function Pieza({ i, className, espera, te, children }: { i: number; className?: string; espera?: React.ReactNode; /** La de «Te esperan» (`data-pieza-te`). */ te?: boolean; children: React.ReactNode }) {
  return (
    <div data-pieza-te={te ? '' : undefined} className={cn('rise min-w-0 empty:hidden lg:@min-[43rem]:mb-6', className)} style={{ '--i': i } as React.CSSProperties}>
      <Suspense fallback={espera === undefined ? <FormaSeccion /> : espera}>{children}</Suspense>
    </div>
  );
}
