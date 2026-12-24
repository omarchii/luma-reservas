import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { NO_SE_GUARDO_SIN_RED } from '@/app/panel/inicio/hojas-textos';
import { cosasDeLaVista, revisadasDeLaVista } from '@/lib/panel/por-revisar/vista';
import { puertaDelMuestrario } from '../datos';
import { listoDevuelto, trasPreguntar } from '@/app/panel/por-revisar/logica-devuelto';
import type { ActionResult } from '@/lib/action-result';
import type { DevueltoFuera } from '@/lib/dinero/devuelto-fuera';
import {
  AHORA,
  COSAS,
  escenaDevuelto,
  FAMILIAS,
  ID_DEVUELTO,
  LISTAS_DEVUELTO,
  NOTA,
  NOTA_LARGA,
  PASOS_DEVUELTO,
  REVISADAS,
  SIN_TITULO,
  SIN_TITULO_REVISADA,
  TIPOS,
  TODOS_LOS_TIPOS,
  type Familia,
  type PasoDevuelto,
  type Tipo,
} from './datos';
import { MuestraPorRevisar } from './muestra';

/*
 * «Por revisar» (T4) con la escena del dibujo (`p16rev`), sin base: las cosas armadas en `datos.ts` pasan por las mismas
 * frases (T3 y R1) y la misma vista que la página de verdad. Solo en pruebas. Controles por la dirección:
 * - `vista`: `porrevisar` (las cinco; por omisión), `revisado` (lo ya revisado), `una` (solo la de `tipo`), `vacia` o
 *   `frases` (las doce nuevas, `p16fr` de p16b.js; con `cuales`).
 * - `cuales`, con `vista=frases` (el control de `p16fr`): `todas` (por omisión), `cuadra`, `error`, `banco` u `otros`.
 * - `tipo`: de cuál se abre la hoja, o la única con `vista=una`: `sinent` (por omisión), `demas`, `contra`, `nose`, `error`
 *   o cualquiera de las doce nuevas (`monto`, `noconf`, `ref`, `gen`, `errok`, `errfin`, `contra2`, `fuera2`, `contra0`,
 *   `fuera0`, `sinent2`, `tardio`).
 * - `paso` de la hoja: `cerrada` (por omisión), `abre` (la nota vacía), `escrita`, `larga` (no cabe), `guardando`, `error` (no se
 *   guardó), `choque` (ya la revisó otra persona: su error y la tarjeta fuera) o `listo` (la tarjeta fuera y el aviso «Listo.»).
 * - `perm`: `con` (puede «Ya lo revisé»; por omisión) o `sin` (ve ingresos, sin reembolsar: sin el botón ni la hoja).
 * - `mas=sintitulo`, con `porrevisar` o `revisado`: suma, en segundo lugar, una cosa sin título (y sin frase).
 * - `vista=devuelto`: «Ya se devolvió», con los controles de `p16dv` (p16d.js): `lista` (`dos`, `una`, `aviso`, `varias`,
 *   `hechas`), `paso` (los trece del dibujo: `PASOS_DEVUELTO`), `cual` (`a` o `b`), `antes` (`no` o `parte`) y `perm`.
 * «Guardar» y «Sí, anotarlo» en el muestrario no van al servidor: tardan un momento y salen bien.
 */

const VISTAS = ['porrevisar', 'revisado', 'una', 'vacia', 'frases'] as const;
const CUALES = Object.keys(FAMILIAS) as Familia[];
const PASOS = ['cerrada', 'abre', 'escrita', 'larga', 'guardando', 'error', 'choque', 'listo'] as const;
const de = <T extends string>(xs: readonly T[], v: unknown, omision: T): T => (xs.find((x) => x === v) ?? omision);

/** Lo que contestaría el servidor en cada paso con error (los textos los pone la misma función que usa la hoja). */
const RESPUESTAS: Partial<Record<PasoDevuelto, ActionResult<DevueltoFuera> | null>> = {
  sindev: { ok: true, data: { tipo: 'sin_devolver' } },
  proceso: { ok: true, data: { tipo: 'pendiente' } },
  nocontesta: { ok: true, data: { tipo: 'sin_respuesta' } },
  nocuadra: { ok: true, data: { tipo: 'no_cuadra', motivo: 'monto' } },
  sinred: null,
  otra: { ok: false, message: 'Paulina ya lo revisó.', code: 'conflict' },
};

type Buscado = Record<string, string | string[] | undefined>;

function Devuelto({ sp }: { sp: Buscado }) {
  const lista = de(LISTAS_DEVUELTO, sp.lista, 'dos');
  const puede = sp.perm !== 'sin';
  // Como el dibujo: sin el permiso, o en «Ya revisado», no hay hoja.
  const paso = puede && lista !== 'hechas' ? de(PASOS_DEVUELTO, sp.paso, 'cerrada') : 'cerrada';
  const { cosas, revisadas, faltaCents } = escenaDevuelto(lista, paso, sp.antes === 'parte' ? 'parte' : 'no');
  const id = lista === 'aviso' || (lista !== 'una' && sp.cual === 'b') ? ID_DEVUELTO.b : ID_DEVUELTO.a;
  const anoto = paso === 'listo' || paso === 'parcial';
  const fuera = paso === 'otra' || paso === 'ido' || (anoto && faltaCents === 0);
  const respuesta = RESPUESTAS[paso];
  const t = respuesta === undefined ? null : trasPreguntar(respuesta);
  const conHoja = paso === 'abre' || paso === 'guardando' || t !== null;
  return (
    <AnchoPagina data-muestra="por-revisar" data-vista="devuelto" data-lista={lista} data-paso={paso}>
      <MuestraPorRevisar
        cosas={cosasDeLaVista(cosas, AHORA)}
        revisadas={revisadasDeLaVista(revisadas, AHORA)}
        ver={lista === 'hechas' ? 'revisado' : 'porrevisar'}
        puedeRevisar={puede}
        // «Ver la venta» sale en las que tienen recibo (Regina y Karla, `lista=varias`), como en la página de verdad. En las demás
        // vistas no se pasa: sus fotos ya están en la Red sin la liga.
        rutaDeVenta="/api/panel/recibos"
        quitadasInicial={fuera ? [ID_DEVUELTO.a, ID_DEVUELTO.b] : []}
        listo={anoto ? listoDevuelto(faltaCents) : null}
        hojaInicial={paso === 'revise' ? { id, nota: '' } : undefined}
        devueltoInicial={conHoja ? { id, guardando: paso === 'guardando', error: t?.tipo === 'error' ? t.error : null, choque: t?.tipo === 'error' && t.choque } : undefined}
      />
    </AnchoPagina>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<Buscado> }) {
  await puertaDelMuestrario();
  const sp = await searchParams;
  if (sp.vista === 'devuelto') return <Devuelto sp={sp} />;
  const vista = de(VISTAS, sp.vista, 'porrevisar');
  const tipo: Tipo = de(TODOS_LOS_TIPOS, sp.tipo, 'sinent');
  const cuales = de(CUALES, sp.cuales, 'todas');
  const paso = de(PASOS, sp.paso, 'cerrada');
  const puede = sp.perm !== 'sin';
  const conSinTitulo = sp.mas === 'sintitulo';
  const cosas = vista === 'vacia' ? [] : vista === 'una' ? [COSAS[tipo]] : vista === 'frases' ? FAMILIAS[cuales].map((t) => COSAS[t]) : TIPOS.map((t) => COSAS[t]);
  if (conSinTitulo && vista === 'porrevisar') cosas.splice(1, 0, SIN_TITULO);
  const revisadas = conSinTitulo ? REVISADAS.toSpliced(1, 0, SIN_TITULO_REVISADA) : REVISADAS;
  const id = COSAS[tipo].id;
  const conHoja = puede && vista !== 'revisado' && vista !== 'vacia' && paso !== 'cerrada' && paso !== 'listo';
  const nota = paso === 'abre' ? '' : paso === 'larga' ? NOTA_LARGA : NOTA;
  const quitadas = vista !== 'revisado' && (paso === 'choque' || paso === 'listo') ? [id] : [];
  return (
    <AnchoPagina data-muestra="por-revisar" data-vista={vista} data-cuales={vista === 'frases' ? cuales : undefined} data-paso={paso}>
      <MuestraPorRevisar
        cosas={cosasDeLaVista(cosas, AHORA)}
        revisadas={revisadasDeLaVista(revisadas, AHORA)}
        ver={vista === 'revisado' ? 'revisado' : 'porrevisar'}
        puedeRevisar={puede}
        quitadasInicial={quitadas}
        listo={paso === 'listo' && vista !== 'revisado' ? 'Listo.' : null}
        hojaInicial={
          conHoja
            ? {
                id,
                nota,
                guardando: paso === 'guardando',
                error: paso === 'error' ? NO_SE_GUARDO_SIN_RED : paso === 'choque' ? 'Ximena ya lo revisó.' : null,
                choque: paso === 'choque',
              }
            : undefined
        }
      />
    </AnchoPagina>
  );
}
