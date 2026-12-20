import { describe, expect, it } from 'vitest';
import type { Pendiente } from '@/lib/acuity/formato';
import { comoResolverPendientes } from '@/lib/acuity/pendientes';

const p = (tipo: Pendiente['tipo']): Pendiente => ({ tipo, clave: 'x', detalle: 'y' });

/** Dónde se resuelve cada pendiente: el mensaje de aplicar y del seco ya no manda todo a decisiones.csv. */
describe('comoResolverPendientes', () => {
  it('la lista de espera se resuelve en el panel, no en decisiones.csv', () => {
    expect(comoResolverPendientes([p('lista_de_espera')])).toBe('resuélvelo en el panel y vuelve a correr el seco (qué hacer con cada uno: pendientes.csv del informe)');
  });

  it('un producto sin equivalente, en mapa-paquetes.csv', () => {
    expect(comoResolverPendientes([p('producto_sin_mapa')])).toBe('resuélvelo en mapa-paquetes.csv y vuelve a correr el seco (qué hacer con cada uno: pendientes.csv del informe)');
  });

  it('varios, cada lugar una vez y en orden: decisiones.csv, mapa-paquetes.csv, el panel', () => {
    const todos = [p('lista_de_espera'), p('correo_en_mayusculas'), p('par'), p('producto_sin_mapa'), p('sin_correo'), p('codigo')];
    expect(comoResolverPendientes(todos)).toBe('resuélvelos en decisiones.csv, mapa-paquetes.csv y el panel, y vuelve a correr el seco (qué hacer con cada uno: pendientes.csv del informe)');
  });

  it('una cuenta desactivada: en el panel (reactivarla) o en decisiones.csv (no_traer)', () => {
    expect(comoResolverPendientes([p('cuenta_desactivada')])).toBe('resuélvelo en decisiones.csv o el panel y vuelve a correr el seco (qué hacer con cada uno: pendientes.csv del informe)');
  });

  it('dos de decisiones.csv: plural, un solo lugar', () => {
    expect(comoResolverPendientes([p('par'), p('codigo')])).toBe('resuélvelos en decisiones.csv y vuelve a correr el seco (qué hacer con cada uno: pendientes.csv del informe)');
  });
});
