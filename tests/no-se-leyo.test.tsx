import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/panel/clases/actions', () => ({ buscarAlumnasAction: vi.fn(), quedanAction: vi.fn(), alumnaDeLaClaseAction: vi.fn(), diaAction: vi.fn(), claseAction: vi.fn(), reservarPorAlumnaAction: vi.fn(), cambiarPorAlumnaAction: vi.fn() }));
// Alumnas 15: el registro ya carga sus componentes (y con ellos sus acciones de servidor).
vi.mock('@/app/panel/alumnas/actions', () => ({ alumnaPorCorreoAction: vi.fn(), darDeAltaAction: vi.fn(), fichaAlumnaAction: vi.fn(), paquetesParaVenderAction: vi.fn(), recibirAlumnaAction: vi.fn() }));
vi.mock('@/components/panel/use-lectura', () => ({ useLectura: vi.fn((clave: string | null) => (clave === null ? null : { tipo: 'error', mensaje: 'Algo salió mal.' })) }));

import { ResultadosBusqueda } from '@/components/panel/buscar-alumna';
import { CuerpoAlumnaClase } from '@/components/panel/hoja-alumna-clase';
import { PasosReservar } from '@/components/panel/hoja-reservar';
import { NoSeLeyo } from '@/components/panel/no-se-leyo';
import { NETWORK_ERROR } from '@/lib/messages';
import type { EntradasDeAlumnas } from '@/lib/panel/entradas-alumnas';

const nada = () => {};
const vacias: EntradasDeAlumnas = { suFicha: null, Cambiarla: null, VenderYReservar: null, AlumnaNueva: null, LlegoSinReserva: null };

describe('no se pudo leer', () => {
  const sola = renderToStaticMarkup(<NoSeLeyo mensaje="Algo salió mal." alReintentar={nada} />);
  it('el error con su ícono (es lo que anuncia el lector, sin el botón) e «Intentar de nuevo»', () => {
    expect(sola).toMatch(/<p role="alert"[^>]*>[\s\S]*<svg[\s\S]*Algo salió mal\.[\s\S]*<\/p><button[\s\S]*Intentar de nuevo/);
  });
  it('es la misma en buscar, en la alumna de la clase y al elegir la clase', () => {
    expect(renderToStaticMarkup(<ResultadosBusqueda estado={{ tipo: 'error', mensaje: 'Algo salió mal.' }} ultimas={[]} alElegir={nada} alReintentar={nada} />)).toContain(sola);
    expect(renderToStaticMarkup(<CuerpoAlumnaClase lectura={{ tipo: 'error', mensaje: 'Algo salió mal.' }} pila="Ana" alReintentar={nada} acciones={[]} entradas={vacias} alTocar={nada} />)).toBe(sola);
    expect(renderToStaticMarkup(<PasosReservar dia="2026-12-09" alumna={{ id: 's9', name: 'Ivonne', lastName: 'Cruz' }} permisos={new Set()} cerrar={nada} entradas={vacias} />)).toContain(sola);
  });
  it('con `salir`, es todo el cuerpo de la hoja: reintentar solo si falló la red o el servidor', () => {
    const hoja = (mensaje: string) => renderToStaticMarkup(<NoSeLeyo mensaje={mensaje} alReintentar={nada} salir="Mejor no" alSalir={nada} />);
    expect(hoja(NETWORK_ERROR)).toMatch(/role="alert"[\s\S]*Intentar de nuevo[\s\S]*Mejor no/);
    expect(hoja('Este día ya pasó.')).toMatch(/role="alert"[\s\S]*Este día ya pasó\.[\s\S]*Mejor no/);
    expect(hoja('Este día ya pasó.')).not.toContain('Intentar de nuevo');
  });
  it('con `conEquis`, es todo el cuerpo y se sale con la ✕ de la hoja: sin botón de salir (D-69; crítica 1, 2026-12-15)', () => {
    const hoja = (mensaje: string) => renderToStaticMarkup(<NoSeLeyo mensaje={mensaje} alReintentar={nada} conEquis />);
    expect(hoja(NETWORK_ERROR)).toMatch(/role="alert"[\s\S]*Intentar de nuevo/);
    expect(hoja(NETWORK_ERROR).match(/<button/g)).toHaveLength(1);
    expect(hoja('Este día ya pasó.')).toMatch(/role="alert"[\s\S]*Este día ya pasó\./);
    expect(hoja('Este día ya pasó.')).not.toContain('<button');
  });
});
