import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { NO_SE_GUARDO_SIN_RED } from '@/app/panel/inicio/hojas-textos';
import { cosasDeLaVista, revisadasDeLaVista } from '@/lib/panel/por-revisar/vista';
import { puertaDelMuestrario } from '../datos';
import { AHORA, COSAS, NOTA, NOTA_LARGA, REVISADAS, TIPOS, type Tipo } from './datos';
import { MuestraPorRevisar } from './muestra';

/*
 * «Por revisar» (T4) con la escena del dibujo (`p16rev`), sin base: las cosas armadas en `datos.ts` pasan por las mismas
 * frases (T3) y la misma vista que la página de verdad. Solo en pruebas. Controles por la dirección:
 * - `vista`: `porrevisar` (las cinco; por omisión), `revisado` (lo ya revisado), `una` (solo la de `tipo`) o `vacia`.
 * - `tipo`: de cuál se abre la hoja, o la única con `vista=una`: `sinent` (por omisión), `demas`, `contra`, `nose` o `error`.
 * - `paso` de la hoja: `cerrada` (por omisión), `abre` (la nota vacía), `escrita`, `larga` (no cabe), `guardando`, `error` (no se
 *   guardó), `choque` (ya la revisó otra persona: su error y la tarjeta fuera) o `listo` (la tarjeta fuera y el aviso «Listo.»).
 * - `perm`: `con` (puede «Ya lo revisé»; por omisión) o `sin` (ve ingresos, sin reembolsar: sin el botón ni la hoja).
 * «Guardar» en el muestrario no va al servidor: tarda un momento y sale bien.
 */

const VISTAS = ['porrevisar', 'revisado', 'una', 'vacia'] as const;
const PASOS = ['cerrada', 'abre', 'escrita', 'larga', 'guardando', 'error', 'choque', 'listo'] as const;
const de = <T extends string>(xs: readonly T[], v: unknown, omision: T): T => (xs.find((x) => x === v) ?? omision);

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await puertaDelMuestrario();
  const sp = await searchParams;
  const vista = de(VISTAS, sp.vista, 'porrevisar');
  const tipo: Tipo = de(TIPOS, sp.tipo, 'sinent');
  const paso = de(PASOS, sp.paso, 'cerrada');
  const puede = sp.perm !== 'sin';
  const cosas = vista === 'vacia' ? [] : vista === 'una' ? [COSAS[tipo]] : TIPOS.map((t) => COSAS[t]);
  const id = COSAS[tipo].id;
  const conHoja = puede && vista !== 'revisado' && vista !== 'vacia' && paso !== 'cerrada' && paso !== 'listo';
  const nota = paso === 'abre' ? '' : paso === 'larga' ? NOTA_LARGA : NOTA;
  const quitadas = vista !== 'revisado' && (paso === 'choque' || paso === 'listo') ? [id] : [];
  return (
    <AnchoPagina data-muestra="por-revisar" data-vista={vista} data-paso={paso}>
      <MuestraPorRevisar
        cosas={cosasDeLaVista(cosas, AHORA)}
        revisadas={revisadasDeLaVista(REVISADAS, AHORA)}
        ver={vista === 'revisado' ? 'revisado' : 'porrevisar'}
        puedeRevisar={puede}
        quitadasInicial={quitadas}
        listo={paso === 'listo' && vista !== 'revisado'}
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
