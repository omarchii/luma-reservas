import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { PageHead } from '@/components/kit/page-head';
import { NoAccess } from '@/components/shell/no-access';
import type { LecturaPaquetes, PaqueteAjuste } from '@/lib/equipo/paquetes';
import { permisosParaLeer } from '@/lib/equipo/sesion';
import { RENGLONES_AJUSTES } from '@/lib/panel/ajustes-registro';
import { saleHojaDeTerminos } from '@/lib/panel/ajustes/liga-textos';
import { existeElMuestrario } from '@/lib/panel/muestrario';
import { requirePanelSession } from '@/lib/session';
import { paquetesAction } from '../actions';
import { NoSeCargo } from '../no-se-cargo';
import { PaquetesVista } from './paquetes-vista';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * Solo en pruebas, para fotografiar sin guardar nada: `?vacio=1`, solo los que no se venden (el vacío con su lista, p13vac);
 * `?alumnas=N`, cada paquete con N alumnas (la pregunta con una y con ninguna); `?escena=`, la escena del dibujo: solo sus
 * paquetes, con las alumnas que tiene cada uno (`PQ`, p3-linea.js:170-171, y `FUERA13`, p13-faltantes.js:38-40). Qué
 * paquetes, según la parte que se fotografía (`paqs13`, p13-faltantes.js:118-123):
 * - `escena=1`: todos los del dibujo (con `vacio=1`, los tres que no se venden: la parte 1);
 * - `escena=lista`: los seis de siempre y, de los otros, solo el que se venda (la mayoría de las partes; «Listo» al crear);
 * - `escena=fuera`: además «Promoción de enero» aunque no se venda (la parte 3 y la tableta, parte 7).
 * Los que una prueba crea no salen. Lo que se toque después va al servidor con lo de verdad.
 */
const SEIS_DEL_DIBUJO: Readonly<Record<string, number>> = {
  'Clase muestra': 3,
  'Clase suelta': 2,
  '8 clases': 11,
  '12 clases': 14,
  '16 clases': 9,
  Ilimitado: 6,
};
const FUERA_DEL_DIBUJO: Readonly<Record<string, number>> = { 'Promoción de enero': 4, '4 clases': 1, '20 clases': 0 };
function enLaEscena(p: PaqueteAjuste, escena: string): boolean {
  if (Object.hasOwn(SEIS_DEL_DIBUJO, p.nombre)) return true;
  if (!Object.hasOwn(FUERA_DEL_DIBUJO, p.nombre)) return false;
  return escena === '1' || p.aLaVenta || (escena === 'fuera' && p.nombre === 'Promoción de enero');
}
function paraLaFoto(l: LecturaPaquetes, sp: Record<string, string | string[] | undefined>): LecturaPaquetes {
  const n = typeof sp.alumnas === 'string' && /^\d+$/.test(sp.alumnas) ? Number(sp.alumnas) : null;
  const escena = typeof sp.escena === 'string' ? sp.escena : null;
  const deEscena = (nombre: string) => (escena ? (SEIS_DEL_DIBUJO[nombre] ?? FUERA_DEL_DIBUJO[nombre]) : undefined);
  return {
    ...l,
    paquetes: l.paquetes
      .filter((p) => (sp.vacio !== '1' || !p.aLaVenta) && (!escena || enLaEscena(p, escena)))
      .map((p) => ({ ...p, alumnas: n ?? deEscena(p.nombre) ?? p.alumnas })),
  };
}

/**
 * Ajustes › Paquetes (spec 9; dibujo `paqs`, bloque 3, p7 y p8). La ven «ajustes.ver» y «paquetes.editar» (como lee la 2b);
 * cambia solo el segundo (`puedeCambiar`). Lo que se guarda sale en la app y en la web (`conLaWeb`). Solo en pruebas
 * (`existeElMuestrario`), `?fallar=paquetes` da la pantalla de error, `?lento=paquetes` tarda 5 s en leer (el «Cargando»,
 * `loading.tsx`), `?terminos=1` saca «Los Términos dicen otra cosa» aunque Textos legales aún no exista (siempre que
 * tenga `textos.editar`), y `?vacio=1`,
 * `?alumnas=N` y `?escena=` (`paraLaFoto`).
 */
export default async function PaquetesPage({ searchParams }: Props) {
  const sesion = await requirePanelSession(); // cada página verifica; el layout no basta
  const permisos = permisosParaLeer(sesion);
  if (!permisos.has('ajustes.ver') && !permisos.has('paquetes.editar')) return <NoAccess />;
  const sp = await searchParams;
  const pruebas = existeElMuestrario(process.env);
  if (pruebas && sp.lento === 'paquetes') await new Promise((listo) => setTimeout(listo, 5000));
  const r = pruebas && sp.fallar === 'paquetes' ? null : await paquetesAction();
  // «Los Términos dicen otra cosa», como en Políticas: con Textos legales encendido (o `?terminos=1` en pruebas) y si puede
  // abrirlos (`textos.editar`); sin el permiso, el guardado de la vigencia va directo al «Listo».
  const conTerminos = saleHojaDeTerminos(permisos, {
    existe: RENGLONES_AJUSTES.some((x) => x.clave === 'textos' && x.existe),
    forzada: pruebas && sp.terminos === '1',
  });
  return (
    // 16 entre piezas en celular y 24 en computadora (libre-d.css:30, 51), con el ancho de sus hermanas.
    <AnchoPagina className="flex flex-col gap-4 lg:gap-6">
      <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Paquetes" className="rise" />
      {r?.ok ? <PaquetesVista lectura={pruebas ? paraLaFoto(r.data, sp) : r.data} conTerminos={conTerminos} /> : <NoSeCargo />}
    </AnchoPagina>
  );
}
