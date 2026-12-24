import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { PageHead } from '@/components/kit/page-head';
import { NoAccess } from '@/components/shell/no-access';
import type { LecturaCobroEnLinea } from '@/lib/compra/ajuste-cobro';
import type { LecturaPoliticas } from '@/lib/equipo/politicas';
import { permisosParaLeer } from '@/lib/equipo/sesion';
import { RENGLONES_AJUSTES } from '@/lib/panel/ajustes-registro';
import { saleHojaDeTerminos } from '@/lib/panel/ajustes/liga-textos';
import { existeElMuestrario } from '@/lib/panel/muestrario';
import { requirePanelSession } from '@/lib/session';
import { politicasAction } from '../actions';
import { NoSeCargo } from '../no-se-cargo';
import { cobroEnLineaAction } from './actions-cobro';
import { COLUMNA_TABLETA } from './columna';
import { PoliticasVista } from './politicas-vista';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * Solo en pruebas (`?programado=AAAA-MM-DD`): «Cancela sin perder su clase» llega con un cambio a 2 horas más ese día,
 * sin guardarlo, para fotografiar el renglón en gris y su hoja. La marca es la de la base: «Quitar el cambio» no escribe
 * nada (ya estaba así).
 */
function conProgramado(l: LecturaPoliticas, desde: string): LecturaPoliticas {
  return {
    ...l,
    grupos: l.grupos.map((g) => ({
      ...g,
      reglas: g.reglas.map((x) => (x.tipo === 'numero' && x.conFecha ? { ...x, programado: { valor: x.valor + 2, desde } } : x)),
    })),
  };
}

/**
 * Solo en pruebas (`?cobro=apag|enc|sinp|prueba|sinf|min`, `?ofrece=varias` y, para los topes de las hojas, `?pago=` y
 * `?lugar=` en minutos): «Cobro en línea» como lo arma el dibujo de H9 (`p16cob`, p16b.js: 30 y 10 min; «Tarjeta y Apple
 * Pay» si Conekta ofrece las cuatro; 15 y 20 min en `min`), sin tocar la base ni la pasarela, para fotografiar cada estado.
 * Guardar sigue yendo al servidor de verdad.
 */
const ESCENAS_COBRO = ['apag', 'enc', 'sinp', 'prueba', 'sinf', 'min'] as const;
type Escena = { cobro?: string | string[]; ofrece?: string | string[]; pago?: string | string[]; lugar?: string | string[] };
const minutosDe = (v: string | string[] | undefined, si: number) => (typeof v === 'string' && /^\d{1,2}$/.test(v) ? Number(v) : si);
function conEscenaCobro(c: LecturaCobroEnLinea, sp: Escena): LecturaCobroEnLinea {
  const est = typeof sp.cobro === 'string' ? sp.cobro : '';
  if (!(ESCENAS_COBRO as readonly string[]).includes(est)) return c;
  const varias = sp.ofrece === 'varias';
  const motivo = est === 'sinp' ? 'sin_pasarela' : est === 'prueba' ? 'llaves_de_prueba' : est === 'sinf' ? 'sin_formas' : est === 'min' ? 'minutos' : null;
  return {
    ...c,
    activo: est === 'enc',
    formas: est === 'sinf' ? [] : varias ? ['tarjeta', 'apple_pay'] : ['tarjeta'],
    ofrece: varias ? ['tarjeta', 'apple_pay', 'google_pay', 'spei'] : ['tarjeta'],
    minutosCobro: minutosDe(sp.pago, est === 'min' ? 15 : 30),
    minutosApartado: minutosDe(sp.lugar, est === 'min' ? 20 : 10),
    motivo,
  };
}

/**
 * Ajustes › Políticas (spec 9; dibujo `pol`, bloque 3, p9 y p10). La ve quien tiene «ajustes.ver» o «politicas.editar»
 * (como lee la 2b); la cambia solo quien tiene el segundo (`puedeCambiar`). La lectura pasa por su acción
 * (`runEquipoRead`: «Ver como» incluido), con «Cobro en línea» (H9) primero. Las dos lecturas deben llegar. Solo en pruebas (`existeElMuestrario`), `?fallar=politicas` da la pantalla de error
 * y `?lento=politicas` tarda 5 s en leer, para fotografiar el «Cargando» (`loading.tsx`); `?terminos=1` saca la hoja de
 * los Términos aunque Textos legales aún no exista; `?programado=` (abajo), el cambio para otro día.
 */
export default async function PoliticasPage({ searchParams }: Props) {
  const sesion = await requirePanelSession(); // cada página verifica; el layout no basta
  const permisos = permisosParaLeer(sesion);
  if (!permisos.has('ajustes.ver') && !permisos.has('politicas.editar')) return <NoAccess />;
  const sp = await searchParams;
  const pruebas = existeElMuestrario(process.env);
  if (pruebas && sp.lento === 'politicas') await new Promise((listo) => setTimeout(listo, 5000));
  const [r, cobro] = pruebas && sp.fallar === 'politicas' ? [null, null] : await Promise.all([politicasAction(), cobroEnLineaAction()]);
  // «Los Términos dicen otra cosa»: con Textos legales encendido (o `?terminos=1` en pruebas) y si puede abrirlos.
  const conTerminos = saleHojaDeTerminos(permisos, {
    existe: RENGLONES_AJUSTES.some((x) => x.clave === 'textos' && x.existe),
    forzada: pruebas && sp.terminos === '1',
  });
  return (
    // 16 entre piezas en celular y 24 en computadora (libre-d.css:30, 51).
    <AnchoPagina className="flex flex-col gap-4 lg:gap-6">
      <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Políticas" className={`rise ${COLUMNA_TABLETA}`} />
      {r?.ok && cobro?.ok ? (
        <PoliticasVista
          lectura={pruebas && typeof sp.programado === 'string' ? conProgramado(r.data, sp.programado) : r.data}
          cobro={pruebas ? conEscenaCobro(cobro.data, sp) : cobro.data}
          conTerminos={conTerminos}
        />
      ) : (
        <NoSeCargo />
      )}
    </AnchoPagina>
  );
}
