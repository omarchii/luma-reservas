import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PaqueteParaVender } from '@/lib/equipo/para-vender';
import { PAGOS_NO_SUMAN, PAQUETE_CAMBIO, PRECIO_CAMBIO, VENTA_REPETIDA, paqueteSchema } from '@/lib/equipo/ventas';
import { MUESTRA_YA_USADA, muestraOtraCuenta } from '@/lib/booking/muestra';
import { armarPaquete, nuevoAltaId, nuevoVentaId, paqueteElegido, pideReleer } from '@/lib/panel/alumnas/venta';

const fuente = (ruta: string) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
const paquete = (key: string, cambia: Partial<PaqueteParaVender> = {}): PaqueteParaVender => ({
  key, name: `${key} clases`, classes: 12, validityDays: 30, priceCents: 210000, isTrial: false, recommended: false, yaLaTomo: false, conOtraCuenta: null, ...cambia,
});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const EFECTIVO = { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 210000 }] };

describe('armar lo que se vende (plan de Alumnas, tarea 2)', () => {
  it('nuevoVentaId y nuevoAltaId: un uuid nuevo cada vez (cada apertura de la hoja, uno)', () => {
    const ids = [...Array.from({ length: 100 }, nuevoVentaId), ...Array.from({ length: 100 }, nuevoAltaId)];
    expect(ids.every((x) => UUID.test(x))).toBe(true);
    expect(new Set(ids).size).toBe(200);
  });

  it('armarPaquete: siempre con `vio` (lo que enseñó la hoja) y el servidor lo acepta, también el Ilimitado, la muestra y la cortesía', () => {
    const id = nuevoVentaId();
    expect(armarPaquete(paquete('12'), id, EFECTIVO)).toEqual({ ventaId: id, typeKey: '12', vio: { clases: 12, vigenciaDias: 30 }, pago: EFECTIVO });
    const ilimitado = armarPaquete(paquete('ilimitado', { classes: null, validityDays: 30, priceCents: 340000 }), id, { cortesia: true });
    expect(ilimitado.vio).toEqual({ clases: null, vigenciaDias: 30 });
    const muestra = armarPaquete(paquete('muestra', { classes: 1, validityDays: 30, isTrial: true }), id, EFECTIVO);
    for (const p of [armarPaquete(paquete('12'), id, EFECTIVO), ilimitado, muestra]) expect(paqueteSchema.safeParse(p).success).toBe(true);
  });

  it('pideReleer: las tres frases del servidor que piden volver a leer los paquetes, ni una más', () => {
    expect(fuente('src/lib/equipo/ventas.ts')).toContain("'Ese paquete ya no se vende.'");
    for (const m of [PRECIO_CAMBIO, PAQUETE_CAMBIO, 'Ese paquete ya no se vende.']) expect(pideReleer(m), m).toBe(true);
    for (const m of [PAGOS_NO_SUMAN, VENTA_REPETIDA, 'Revisa los datos.', muestraOtraCuenta('Ana López'), MUESTRA_YA_USADA, '', 'ese paquete ya no se vende.']) {
      expect(pideReleer(m), m).toBe(false);
    }
  });

  it('paqueteElegido: solo si sigue en la lista y se puede vender (no la muestra que ya tomó)', () => {
    const ps = [paquete('muestra', { isTrial: true, classes: 1, yaLaTomo: true }), paquete('12'), paquete('3', { classes: 3 })];
    expect(paqueteElegido(ps, null)).toBeNull();
    expect(paqueteElegido(ps, 'muestra')).toBeNull();
    expect(paqueteElegido(ps, 'ya-no-esta')).toBeNull();
    expect(paqueteElegido(ps, '3')).toBe(ps[2]);
    expect(paqueteElegido([], '12')).toBeNull();
  });
});

describe('lo que llega al navegador (regla del marco)', () => {
  // Cada `import` o `export … from` que no es `type`: el módulo que trae valores.
  const valores = (texto: string) => [...texto.matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)].map((m) => m[1]);

  it('los tres archivos del dinero solo traen tipos del servidor (ni la base, ni `@/lib/equipo`, ni `@/lib/alumna`)', () => {
    expect(valores(fuente('src/lib/formato-dinero.ts'))).toEqual([]);
    expect(valores(fuente('src/lib/panel/alumnas/pago.ts'))).toEqual(['@/lib/formato-dinero']);
    expect(valores(fuente('src/lib/panel/alumnas/venta.ts'))).toEqual([]);
    for (const r of ['src/lib/formato-dinero.ts', 'src/lib/panel/alumnas/pago.ts', 'src/lib/panel/alumnas/venta.ts']) {
      expect(fuente(r), r).not.toMatch(/\bimport\(|\brequire\(/);
    }
    // La regla atrapa lo que debe atrapar.
    expect(valores("import { db } from '@/db';\nimport type { Pago } from '@/lib/equipo/ventas';\nimport 'server-only';")).toEqual(['@/db', 'server-only']);
  });
});
