import { describe, expect, it } from 'vitest';
import {
  aplicarCorreosDecididos, gmailCanonico, juntarCuentas, limpiarCorreo, nombreCanonico, type CuentaParecida,
} from '@/lib/acuity/cuentas';
import { ErrorAcuity } from '@/lib/acuity/errores';
import type { Clienta, DatosAcuity, Decision, PaqueteAcuity, ReservaAcuity } from '@/lib/acuity/formato';
import { datosDePrueba } from './helpers/acuity';

// Ayudas propias de esta prueba (no van en tests/helpers/acuity.ts, que es de T1).
let fila = 10;
const clienta = (correo: string, nombre: string, apellido: string, telefono = '', f = fila++): Clienta => ({
  correo, nombre, apellido, telefono, fila: f,
});
const base = datosDePrueba();
const reserva = (idAcuity: string, correo: string, cambios: Partial<ReservaAcuity> = {}): ReservaAcuity => ({
  ...base.reservas[0], idAcuity, correo, codigo: '', fila: fila++, ...cambios,
});
const paquete = (codigo: string, correo: string, cambios: Partial<PaqueteAcuity> = {}): PaqueteAcuity => ({
  ...base.paquetes[0], codigo, correo, fila: fila++, ...cambios,
});
const par = (clave: string, decision: 'juntar' | 'separadas', queda: string | null = null): Decision => ({ caso: 'par', clave, decision, queda });
const luma = (id: string, email: string, cambios: Partial<CuentaParecida> = {}): CuentaParecida => ({
  id, email, phone: null, nombreCanonico: '', gmail: gmailCanonico(email), active: true, ...cambios,
});

type Opciones = {
  conAlgo?: string[];
  existentes?: [string, { id: string; active: boolean }][];
  parecidas?: CuentaParecida[];
};

/** Lo que hará `armarPlan`: primero las decisiones de correo, luego juntar. */
function juntar(parcial: Partial<DatosAcuity>, o: Opciones = {}) {
  const d = aplicarCorreosDecididos(datosDePrueba({ clientas: [], paquetes: [], reservas: [], ...parcial }));
  return juntarCuentas(d, new Set(o.conAlgo ?? []), new Map(o.existentes ?? []), o.parecidas ?? []);
}

function errores(fn: () => unknown): string[] {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(ErrorAcuity);
    return (e as ErrorAcuity).lista;
  }
  throw new Error('no lanzó');
}

describe('limpiar y comparar', () => {
  it('#1 limpiarCorreo: sin espacios y en minúsculas', () => {
    expect(limpiarCorreo('  Ana@Ejemplo.MX ')).toBe('ana@ejemplo.mx');
    expect(limpiarCorreo('   ')).toBe('');
  });

  it('#2 gmailCanonico: sin puntos ni +algo en Gmail; otros dominios quedan igual', () => {
    expect(gmailCanonico('A.n.a+pilates@GoogleMail.com')).toBe('ana@gmail.com');
    expect(gmailCanonico('bea@ejemplo.mx')).toBe('bea@ejemplo.mx');
    expect(gmailCanonico('be.a+x@ejemplo.mx')).toBe('be.a+x@ejemplo.mx');
  });

  it('#3 nombreCanonico: sin acentos, minúsculas y un espacio', () => {
    expect(nombreCanonico('  María José ', 'Pérez  López')).toBe('maria jose perez lopez');
    expect(nombreCanonico('', '')).toBe('');
  });
});

describe('aplicarCorreosDecididos', () => {
  it('#6 limpia los correos y pone el decidido por código (paquete) y por id_acuity (reserva); es idempotente', () => {
    const datos = datosDePrueba({
      clientas: [clienta('  ANA@Ejemplo.mx ', 'Ana', 'Prueba', '', 2)],
      paquetes: [paquete('P-1', 'Ana@ejemplo.mx'), paquete('P-9', '', { nombreDeQuien: 'Bea Prueba' })],
      reservas: [reserva('A-1', 'ANA@ejemplo.mx', { codigo: 'P-1' }), reserva('A-9', '', { nombre: 'Carla', apellido: 'Prueba', telefono: '998 111 5530' })],
      decisiones: [
        { caso: 'tipo_grupo', tipo: 'Reformer grupal' },
        { caso: 'correo', clave: 'P-9', correo: 'bea@ejemplo.mx' },
        { caso: 'correo', clave: 'A-9', correo: 'carla@ejemplo.mx' },
      ],
    });
    const d = aplicarCorreosDecididos(datos);
    expect(d.clientas.map((c) => c.correo)).toEqual(['ana@ejemplo.mx']);
    expect(d.paquetes.map((p) => [p.codigo, p.correo])).toEqual([['P-1', 'ana@ejemplo.mx'], ['P-9', 'bea@ejemplo.mx']]);
    expect(d.reservas.map((r) => [r.idAcuity, r.correo])).toEqual([['A-1', 'ana@ejemplo.mx'], ['A-9', 'carla@ejemplo.mx']]);
    expect(aplicarCorreosDecididos(d)).toEqual(d);
    expect(datos.paquetes[1].correo).toBe(''); // no toca la entrada

    const c = juntarCuentas(d, new Set(['ana@ejemplo.mx', 'bea@ejemplo.mx', 'carla@ejemplo.mx']), new Map(), []);
    expect([...c.alumnas.keys()]).toEqual(['ana@ejemplo.mx', 'bea@ejemplo.mx', 'carla@ejemplo.mx']);
    // Bea solo trae su paquete: su nombre sale de «nombre_de_quien».
    expect(c.alumnas.get('bea@ejemplo.mx')).toMatchObject({ nombre: 'Bea Prueba', apellido: '', telefono: null });
    expect(c.alumnas.get('carla@ejemplo.mx')).toMatchObject({ nombre: 'Carla', apellido: 'Prueba', telefono: '+52 998 111 5530' });
    expect(c.pendientes).toEqual([]);
  });
});

describe('juntarCuentas', () => {
  it('#4 dos filas con el mismo correo son una alumna; nombre y teléfono de la fila de la reserva más reciente', () => {
    const c = juntar(
      {
        clientas: [clienta('ANA@ejemplo.mx', 'Ana', 'Uno', '998 111 0001', 2), clienta('ana@ejemplo.mx', 'Ana', 'Dos', '998 111 0002', 3)],
        reservas: [
          reserva('A-2', 'ana@ejemplo.mx', { nombre: 'Ana', apellido: 'Dos', telefono: '998 111 0002', reservadaEl: '2026-12-20T10:00:00-05:00' }),
          reserva('A-1', 'ANA@ejemplo.mx', { nombre: 'Ana', apellido: 'Uno', telefono: '998 111 0001', reservadaEl: '2026-12-10T10:00:00-05:00' }),
        ],
      },
      { conAlgo: ['ana@ejemplo.mx'] },
    );
    expect([...c.alumnas.keys()]).toEqual(['ana@ejemplo.mx']);
    const ana = c.alumnas.get('ana@ejemplo.mx')!;
    expect(ana).toMatchObject({ nombre: 'Ana', apellido: 'Dos', telefono: '+52 998 111 0002', existente: null });
    expect(ana.avisos).toContain('Dos filas de Acuity con este correo y distinto nombre: Ana Uno, Ana Dos');
    expect(c.pares).toEqual([]);
    expect(c.pendientes).toEqual([]);
  });

  it('#4 las mismas filas con el mismo nombre no dan aviso de nombre', () => {
    const c = juntar(
      { clientas: [clienta('ana@ejemplo.mx', 'Ana', 'Prueba', '998 111 0001', 2), clienta('ANA@ejemplo.mx', 'ana', 'prueba', '998 111 0001', 3)] },
      { conAlgo: ['ana@ejemplo.mx'] },
    );
    expect(c.alumnas.get('ana@ejemplo.mx')!.avisos).toEqual([]);
  });

  it('#7 clienta sin correo y sin nada que traer: no sale', () => {
    const c = juntar({ clientas: [clienta('', 'Dora', 'Prueba', '998 111 5530')] }, { conAlgo: [] });
    expect(c.alumnas.size).toBe(0);
    expect(c.pendientes).toEqual([]);
    expect(c.pares).toEqual([]);
  });

  it('#8 dos Gmail que llegan al mismo buzón dan par, no se juntan solos', () => {
    const c = juntar(
      { clientas: [clienta('ana.p@gmail.com', 'Ana', 'Prueba', '998 111 0001'), clienta('anap@gmail.com', 'Anita', 'Otra', '998 111 0002')] },
      { conAlgo: ['ana.p@gmail.com', 'anap@gmail.com'] },
    );
    expect(c.pares).toEqual([{ a: 'ana.p@gmail.com', b: 'anap@gmail.com', por: ['gmail'] }]);
    expect(c.pendientes).toEqual([expect.objectContaining({ tipo: 'par', clave: 'ana.p@gmail.com|anap@gmail.com' })]);
    expect(c.alumnas.size).toBe(2);
    expect(c.alias.size).toBe(0);
  });

  it('#9 mismo teléfono, nombres distintos: par por teléfono; separadas deja dos alumnas', () => {
    const datos = {
      clientas: [clienta('mama@ejemplo.mx', 'Rosa', 'Prueba', '998 111 5530'), clienta('hija@ejemplo.mx', 'Lupe', 'Prueba', '998-111-55-30')],
    };
    const o = { conAlgo: ['mama@ejemplo.mx', 'hija@ejemplo.mx'] };
    const sin = juntar(datos, o);
    expect(sin.pares).toEqual([{ a: 'hija@ejemplo.mx', b: 'mama@ejemplo.mx', por: ['telefono'] }]);
    expect(sin.pendientes.map((p) => p.tipo)).toEqual(['par']);

    const con = juntar({ ...datos, decisiones: [par('hija@ejemplo.mx|mama@ejemplo.mx', 'separadas')] }, o);
    expect(con.pares).toEqual(sin.pares); // el informe lo sigue enseñando
    expect(con.pendientes).toEqual([]);
    expect([...con.alumnas.keys()]).toEqual(['hija@ejemplo.mx', 'mama@ejemplo.mx']);
  });

  it('#10 juntar con queda = b: una alumna b y alias a → b', () => {
    const c = juntar(
      {
        clientas: [clienta('ana.p@gmail.com', 'Ana', 'Prueba'), clienta('anap@gmail.com', 'Ana', 'Prueba')],
        decisiones: [par('ana.p@gmail.com|anap@gmail.com', 'juntar', 'anap@gmail.com')],
      },
      { conAlgo: ['ana.p@gmail.com', 'anap@gmail.com'] },
    );
    expect([...c.alumnas.keys()]).toEqual(['anap@gmail.com']);
    expect(c.alias.get('ana.p@gmail.com')).toBe('anap@gmail.com');
    expect(c.alias.has('anap@gmail.com')).toBe(false);
    expect(c.pendientes).toEqual([]);
    expect(c.pares).toEqual([{ a: 'ana.p@gmail.com', b: 'anap@gmail.com', por: ['nombre', 'gmail'] }]);
  });

  it('#11 juntar con un queda que no es ninguno de los dos: error', () => {
    const lista = errores(() =>
      juntar(
        { clientas: [clienta('a@ejemplo.mx', 'Ana', 'Prueba'), clienta('b@ejemplo.mx', 'Ana', 'Prueba')], decisiones: [par('a@ejemplo.mx|b@ejemplo.mx', 'juntar', 'c@ejemplo.mx')] },
        { conAlgo: ['a@ejemplo.mx', 'b@ejemplo.mx'] },
      ),
    );
    expect(lista).toContain('decisiones.csv: el par a@ejemplo.mx|b@ejemplo.mx dice que se queda c@ejemplo.mx, que no es ninguno de los dos');
  });

  it('#12 correo que ya existe en LÜMA, activo: va a esa cuenta y no se avisa de su celular', () => {
    const c = juntar(
      { clientas: [clienta('ana@ejemplo.mx', 'Ana', 'Prueba', 'abc')] },
      { conAlgo: ['ana@ejemplo.mx'], existentes: [['ana@ejemplo.mx', { id: 'u1', active: true }]] },
    );
    const ana = c.alumnas.get('ana@ejemplo.mx')!;
    expect(ana.existente).toEqual({ id: 'u1', active: true });
    expect(ana.avisos).toEqual([]); // su celular no se guarda: no se toca lo que ya tiene
    expect(c.pendientes).toEqual([]);
  });

  it('#13 cuenta desactivada: pendiente; con no_traer sale de alumnas y lo dice noTraidas', () => {
    const datos = { clientas: [clienta('ana@ejemplo.mx', 'Ana', 'Prueba')] };
    const o: Opciones = { conAlgo: ['ana@ejemplo.mx'], existentes: [['ana@ejemplo.mx', { id: 'u1', active: false }]] };
    const sin = juntar(datos, o);
    expect(sin.pendientes).toEqual([expect.objectContaining({ tipo: 'cuenta_desactivada', clave: 'ana@ejemplo.mx' })]);
    expect(sin.pendientes[0].detalle).toContain('el panel no la puede reactivar');
    expect(sin.alumnas.get('ana@ejemplo.mx')!.existente).toEqual({ id: 'u1', active: false });
    expect(sin.noTraidas).toEqual([]);

    const con = juntar({ ...datos, decisiones: [{ caso: 'cuenta_existente', correo: 'ana@ejemplo.mx', decision: 'no_traer' }] }, o);
    expect(con.alumnas.size).toBe(0);
    expect(con.pendientes).toEqual([]);
    expect(con.noTraidas).toEqual([{ correo: 'ana@ejemplo.mx', existente: { id: 'u1', active: false } }]);
  });

  it('#13 no_traer también saca a una cuenta activa, y la quita de los pares', () => {
    const c = juntar(
      {
        clientas: [clienta('ana@ejemplo.mx', 'Ana', 'Prueba', '998 111 5530'), clienta('bea@ejemplo.mx', 'Bea', 'Prueba', '998 111 5530')],
        decisiones: [{ caso: 'cuenta_existente', correo: 'ana@ejemplo.mx', decision: 'no_traer' }],
      },
      { conAlgo: ['ana@ejemplo.mx', 'bea@ejemplo.mx'], existentes: [['ana@ejemplo.mx', { id: 'u1', active: true }]] },
    );
    expect([...c.alumnas.keys()]).toEqual(['bea@ejemplo.mx']);
    expect(c.pares).toEqual([]);
    expect(c.pendientes).toEqual([]);
    expect(c.noTraidas).toEqual([{ correo: 'ana@ejemplo.mx', existente: { id: 'u1', active: true } }]);
  });

  it('#14 el teléfono se normaliza; si no se puede, null y aviso', () => {
    const c = juntar(
      { clientas: [clienta('ana@ejemplo.mx', 'Ana', 'Prueba', '998-111-55-30'), clienta('bea@ejemplo.mx', 'Bea', 'Prueba', 'abc')] },
      { conAlgo: ['ana@ejemplo.mx', 'bea@ejemplo.mx'] },
    );
    expect(c.alumnas.get('ana@ejemplo.mx')).toMatchObject({ telefono: '+52 998 111 5530', avisos: [] });
    expect(c.alumnas.get('bea@ejemplo.mx')).toMatchObject({ telefono: null, avisos: ['No se pudo leer su celular (abc)'] });
  });

  it('#15 un par por teléfono con alguien que no trae nada no es par', () => {
    const c = juntar(
      { clientas: [clienta('ana@ejemplo.mx', 'Ana', 'Prueba', '998 111 5530'), clienta('bea@ejemplo.mx', 'Bea', 'Prueba', '998 111 5530')] },
      { conAlgo: ['ana@ejemplo.mx'] },
    );
    expect(c.pares).toEqual([]);
    expect([...c.alumnas.keys()]).toEqual(['ana@ejemplo.mx']);
  });
});

describe('juntarCuentas contra las cuentas de LÜMA (R11)', () => {
  const ana = { clientas: [clienta('ana@ejemplo.mx', 'Ana', 'Prueba', '998-111-55-30')] };

  it('par por teléfono con una cuenta de LÜMA', () => {
    const c = juntar(ana, { conAlgo: ['ana@ejemplo.mx'], parecidas: [luma('u9', 'bea@ejemplo.mx', { phone: '+52 998 111 5530', nombreCanonico: 'bea otra' })] });
    expect(c.pares).toEqual([{ a: 'ana@ejemplo.mx', b: 'bea@ejemplo.mx', por: ['telefono'] }]);
    expect(c.pendientes).toEqual([expect.objectContaining({ tipo: 'par', clave: 'ana@ejemplo.mx|bea@ejemplo.mx' })]);
    expect(c.pendientes[0].detalle).toContain('bea@ejemplo.mx ya tiene cuenta en LÜMA');
    expect([...c.alumnas.keys()]).toEqual(['ana@ejemplo.mx']);
  });

  it('par por nombre con una cuenta de LÜMA', () => {
    const c = juntar(ana, { conAlgo: ['ana@ejemplo.mx'], parecidas: [luma('u9', 'ana.prueba@ejemplo.mx', { nombreCanonico: 'ana prueba' })] });
    expect(c.pares).toEqual([{ a: 'ana.prueba@ejemplo.mx', b: 'ana@ejemplo.mx', por: ['nombre'] }]);
  });

  it('par por Gmail con una cuenta de LÜMA', () => {
    const c = juntar(
      { clientas: [clienta('ana.p@gmail.com', 'Ana', 'Prueba')] },
      { conAlgo: ['ana.p@gmail.com'], parecidas: [luma('u9', 'anap@gmail.com', { nombreCanonico: 'otra persona' })] },
    );
    expect(c.pares).toEqual([{ a: 'ana.p@gmail.com', b: 'anap@gmail.com', por: ['gmail'] }]);
  });

  it('no se empareja con su propia cuenta (mismo correo)', () => {
    const c = juntar(ana, {
      conAlgo: ['ana@ejemplo.mx'],
      existentes: [['ana@ejemplo.mx', { id: 'u1', active: true }]],
      parecidas: [luma('u1', 'ana@ejemplo.mx', { phone: '+52 998 111 5530', nombreCanonico: 'ana prueba' })],
    });
    expect(c.pares).toEqual([]);
    expect(c.pendientes).toEqual([]);
    expect(c.alumnas.get('ana@ejemplo.mx')!.existente).toEqual({ id: 'u1', active: true });
  });

  it('su cuenta de LÜMA con mayúsculas en el correo: pendiente correo_en_mayusculas, y es esa cuenta', () => {
    const c = juntar(ana, {
      conAlgo: ['ana@ejemplo.mx'],
      parecidas: [luma('u1', 'Ana@Ejemplo.mx', { phone: '+52 998 111 5530', nombreCanonico: 'ana prueba' })],
    });
    expect(c.pares).toEqual([]);
    expect(c.pendientes).toEqual([expect.objectContaining({ tipo: 'correo_en_mayusculas', clave: 'ana@ejemplo.mx' })]);
    expect(c.pendientes[0].detalle).toContain('Ana@Ejemplo.mx');
    expect(c.alumnas.get('ana@ejemplo.mx')!.existente).toEqual({ id: 'u1', active: true });
  });

  it('juntar con queda = la cuenta de LÜMA la manda a esa cuenta', () => {
    const c = juntar(
      { ...ana, decisiones: [par('ana@ejemplo.mx|bea@ejemplo.mx', 'juntar', 'bea@ejemplo.mx')] },
      { conAlgo: ['ana@ejemplo.mx'], parecidas: [luma('u9', 'bea@ejemplo.mx', { phone: '+52 998 111 5530' })] },
    );
    expect([...c.alumnas.keys()]).toEqual(['bea@ejemplo.mx']);
    expect(c.alumnas.get('bea@ejemplo.mx')!.existente).toEqual({ id: 'u9', active: true });
    expect(c.alias).toEqual(new Map([['ana@ejemplo.mx', 'bea@ejemplo.mx']]));
    expect(c.pendientes).toEqual([]);
  });

  it('juntar hacia una cuenta de LÜMA desactivada: pendiente cuenta_desactivada', () => {
    const c = juntar(
      { ...ana, decisiones: [par('ana@ejemplo.mx|bea@ejemplo.mx', 'juntar', 'bea@ejemplo.mx')] },
      { conAlgo: ['ana@ejemplo.mx'], parecidas: [luma('u9', 'bea@ejemplo.mx', { phone: '+52 998 111 5530', active: false })] },
    );
    expect(c.pendientes).toEqual([expect.objectContaining({ tipo: 'cuenta_desactivada', clave: 'bea@ejemplo.mx' })]);
  });

  it('juntar hacia una cuenta de LÜMA con mayúsculas: pendiente correo_en_mayusculas', () => {
    const c = juntar(
      { ...ana, decisiones: [par('ana@ejemplo.mx|bea@ejemplo.mx', 'juntar', 'bea@ejemplo.mx')] },
      { conAlgo: ['ana@ejemplo.mx'], parecidas: [luma('u9', 'Bea@ejemplo.mx', { phone: '+52 998 111 5530' })] },
    );
    expect(c.pendientes).toEqual([expect.objectContaining({ tipo: 'correo_en_mayusculas', clave: 'bea@ejemplo.mx' })]);
  });

  it('juntar una cuenta de LÜMA en un correo de Acuity: error (no se mueve una cuenta que ya existe)', () => {
    const lista = errores(() =>
      juntar(
        { ...ana, decisiones: [par('ana@ejemplo.mx|bea@ejemplo.mx', 'juntar', 'ana@ejemplo.mx')] },
        { conAlgo: ['ana@ejemplo.mx'], parecidas: [luma('u9', 'bea@ejemplo.mx', { phone: '+52 998 111 5530' })] },
      ),
    );
    expect(lista).toEqual([expect.stringContaining('bea@ejemplo.mx ya es una cuenta de LÜMA')]);
  });
});

describe('juntarCuentas: cadenas, ciclos y orden', () => {
  const tres = { clientas: [clienta('a@ejemplo.mx', 'Ana', 'Prueba'), clienta('b@ejemplo.mx', 'Ana', 'Prueba'), clienta('c@ejemplo.mx', 'Ana', 'Prueba')] };
  const o = { conAlgo: ['a@ejemplo.mx', 'b@ejemplo.mx', 'c@ejemplo.mx'] };

  it('una cadena a → b → c llega hasta c', () => {
    const c = juntar(
      { ...tres, decisiones: [par('a@ejemplo.mx|b@ejemplo.mx', 'juntar', 'b@ejemplo.mx'), par('b@ejemplo.mx|c@ejemplo.mx', 'juntar', 'c@ejemplo.mx'), par('a@ejemplo.mx|c@ejemplo.mx', 'separadas')] },
      o,
    );
    expect([...c.alumnas.keys()]).toEqual(['c@ejemplo.mx']);
    expect([...c.alias]).toEqual([['a@ejemplo.mx', 'c@ejemplo.mx'], ['b@ejemplo.mx', 'c@ejemplo.mx']]);
    expect(c.alumnas.get('c@ejemplo.mx')!.avisos).toContain('Se le junta lo de a@ejemplo.mx y b@ejemplo.mx (decisiones.csv)');
    expect(c.pendientes).toEqual([]);
  });

  it('un ciclo es error', () => {
    const lista = errores(() =>
      juntar(
        { ...tres, decisiones: [par('a@ejemplo.mx|b@ejemplo.mx', 'juntar', 'b@ejemplo.mx'), par('b@ejemplo.mx|c@ejemplo.mx', 'juntar', 'c@ejemplo.mx'), par('a@ejemplo.mx|c@ejemplo.mx', 'juntar', 'a@ejemplo.mx')] },
        o,
      ),
    );
    expect(lista).toEqual([expect.stringContaining('dan la vuelta (a@ejemplo.mx → b@ejemplo.mx → c@ejemplo.mx → a@ejemplo.mx)')]);
  });

  it('un correo que se junta con dos distintos es error', () => {
    const lista = errores(() =>
      juntar({ ...tres, decisiones: [par('a@ejemplo.mx|b@ejemplo.mx', 'juntar', 'b@ejemplo.mx'), par('a@ejemplo.mx|c@ejemplo.mx', 'juntar', 'c@ejemplo.mx')] }, o),
    );
    expect(lista).toEqual(['decisiones.csv: a@ejemplo.mx se junta con b@ejemplo.mx y también con c@ejemplo.mx: decide solo una']);
  });

  it('no_traer y juntar sobre el mismo correo es error', () => {
    const lista = errores(() =>
      juntar(
        { ...tres, decisiones: [{ caso: 'cuenta_existente', correo: 'a@ejemplo.mx', decision: 'no_traer' }, par('a@ejemplo.mx|b@ejemplo.mx', 'juntar', 'b@ejemplo.mx')] },
        { ...o, existentes: [['a@ejemplo.mx', { id: 'u1', active: true }]] },
      ),
    );
    expect(lista).toEqual([expect.stringContaining('a@ejemplo.mx dice no_traer')]);
  });

  it('el resultado no cambia si se barajan los renglones', () => {
    const datos: Partial<DatosAcuity> = {
      clientas: [
        clienta('ANA@ejemplo.mx', 'Ana', 'Uno', '998 111 0001', 2),
        clienta('ana@ejemplo.mx', 'Ana', 'Dos', '998 111 0002', 3),
        clienta('mama@ejemplo.mx', 'Rosa', 'Prueba', '998 222 0000', 4),
        clienta('hija@ejemplo.mx', 'Lupe', 'Prueba', '998 222 0000', 5),
        clienta('ana.p@gmail.com', 'Ana', 'Pe', 'abc', 6),
        clienta('', 'Dora', 'Prueba', '', 7),
      ],
      paquetes: [paquete('P-1', 'anap@gmail.com', { nombreDeQuien: 'Ana Pe', fila: 2 }), paquete('P-2', 'ana@ejemplo.mx', { fila: 3 })],
      reservas: [
        reserva('A-1', 'ana@ejemplo.mx', { nombre: 'Ana', apellido: 'Uno', reservadaEl: '2026-12-10T10:00:00-05:00', fila: 2 }),
        reserva('A-2', 'ana@ejemplo.mx', { nombre: 'Ana', apellido: 'Dos', reservadaEl: '2026-12-20T10:00:00-05:00', fila: 3 }),
        reserva('A-3', 'mama@ejemplo.mx', { fila: 4 }),
      ],
      decisiones: [par('ana.p@gmail.com|anap@gmail.com', 'juntar', 'anap@gmail.com'), { caso: 'tipo_grupo', tipo: 'Reformer grupal' }],
    };
    const conAlgo = ['ana@ejemplo.mx', 'mama@ejemplo.mx', 'hija@ejemplo.mx', 'ana.p@gmail.com', 'anap@gmail.com'];
    const parecidas = [luma('u5', 'rosa@ejemplo.mx', { nombreCanonico: 'rosa prueba' }), luma('u6', 'Lupe@ejemplo.mx', { phone: '998 222 0000' })];
    const r1 = juntar(datos, { conAlgo, parecidas });
    const al = <T,>(xs: T[] | undefined) => [...(xs ?? [])].reverse();
    const r2 = juntar(
      { clientas: al(datos.clientas), paquetes: al(datos.paquetes), reservas: al(datos.reservas), decisiones: al(datos.decisiones) },
      { conAlgo: al(conAlgo), parecidas: al(parecidas) },
    );
    expect([...r2.alumnas]).toEqual([...r1.alumnas]);
    expect([...r2.alias]).toEqual([...r1.alias]);
    expect(r2.pares).toEqual(r1.pares);
    expect(r2.pendientes).toEqual(r1.pendientes);
    expect(r1.pares.length).toBeGreaterThan(1);
    expect(r1.alumnas.get('ana@ejemplo.mx')).toMatchObject({ apellido: 'Dos' });
  });
});

describe('arreglos de la revisión de T4', () => {
  it('caso=correo sobre un renglón que ya trae otro correo es error (paquete y reserva)', () => {
    const datos = datosDePrueba({
      paquetes: [paquete('P-1', 'ana@ejemplo.mx')],
      reservas: [reserva('A-1', 'Ana@Ejemplo.mx'), reserva('A-2', 'bea@ejemplo.mx')],
      decisiones: [
        { caso: 'correo', clave: 'P-1', correo: 'bea@ejemplo.mx' },
        { caso: 'correo', clave: 'A-1', correo: 'carla@ejemplo.mx' },
        { caso: 'correo', clave: 'A-2', correo: 'bea@ejemplo.mx' }, // ya trae ese mismo: no es error
      ],
    });
    expect(errores(() => aplicarCorreosDecididos(datos))).toEqual([
      'decisiones.csv: el paquete P-1 ya trae ana@ejemplo.mx; para cambiar de dueña usa caso=codigo',
      'decisiones.csv: la reserva A-1 ya trae ana@ejemplo.mx; caso=correo solo llena las que van sin correo',
    ]);
  });

  it('un correo de Acuity que ya tiene cuenta en LÜMA no se junta hacia otro', () => {
    const datos = {
      clientas: [clienta('ana@ejemplo.mx', 'Ana', 'Prueba'), clienta('ana2@ejemplo.mx', 'Ana', 'Prueba')],
      decisiones: [par('ana2@ejemplo.mx|ana@ejemplo.mx', 'juntar', 'ana2@ejemplo.mx')],
    };
    const o = { conAlgo: ['ana@ejemplo.mx', 'ana2@ejemplo.mx'] };
    expect(errores(() => juntar(datos, { ...o, existentes: [['ana@ejemplo.mx', { id: 'u1', active: true }]] }))).toEqual([
      'decisiones.csv: el par ana2@ejemplo.mx|ana@ejemplo.mx junta en ana2@ejemplo.mx, pero ana@ejemplo.mx ya es una cuenta de LÜMA y no se mueve: solo se puede juntar hacia la cuenta de LÜMA, o dejarlas separadas',
    ]);
    const dos = errores(() =>
      juntar(datos, { ...o, existentes: [['ana@ejemplo.mx', { id: 'u1', active: true }], ['ana2@ejemplo.mx', { id: 'u2', active: true }]] }),
    );
    expect(dos).toEqual([expect.stringContaining('las dos ya son cuentas de LÜMA, déjalas separadas')]);
  });

  it('juntar hacia un correo que no trae nada ni es una cuenta parecida es error', () => {
    const lista = errores(() =>
      juntar(
        { clientas: [clienta('ana@ejemplo.mx', 'Ana', 'Prueba')], decisiones: [par('ana@ejemplo.mx|bea@ejemplo.mx', 'juntar', 'bea@ejemplo.mx')] },
        { conAlgo: ['ana@ejemplo.mx'] },
      ),
    );
    expect(lista).toEqual(['decisiones.csv: el par ana@ejemplo.mx|bea@ejemplo.mx junta en bea@ejemplo.mx, que no trae nada ni es una cuenta de LÜMA que se le parezca']);
  });

  it('un juntar cuyo correo que se va ya no trae nada se ignora', () => {
    const c = juntar(
      { clientas: [clienta('ana@ejemplo.mx', 'Ana', 'Prueba')], decisiones: [par('ana@ejemplo.mx|bea@ejemplo.mx', 'juntar', 'ana@ejemplo.mx')] },
      { conAlgo: ['ana@ejemplo.mx'] },
    );
    expect([...c.alumnas.keys()]).toEqual(['ana@ejemplo.mx']);
    expect(c.alias.size).toBe(0);
    expect(c.alumnas.get('ana@ejemplo.mx')!.avisos).toEqual([]);
  });

  it('el aviso de distinto nombre cuenta también sus reservas y nombre_de_quien', () => {
    const c = juntar(
      {
        clientas: [clienta('casa@ejemplo.mx', 'Rosa', 'Prueba', '', 2)],
        reservas: [reserva('A-1', 'casa@ejemplo.mx', { nombre: 'Lupe', apellido: 'Prueba' })],
        paquetes: [paquete('P-1', 'casa@ejemplo.mx', { nombreDeQuien: 'Rosa Prueba' }), paquete('P-2', 'casa@ejemplo.mx', { nombreDeQuien: 'Mari Prueba' })],
      },
      { conAlgo: ['casa@ejemplo.mx'] },
    );
    expect(c.alumnas.get('casa@ejemplo.mx')!.avisos).toContain('Dos filas de Acuity con este correo y distinto nombre: Rosa Prueba, Lupe Prueba, Mari Prueba');
  });

  it('el texto del par dice que ya tiene cuenta también del correo de Acuity que ya existe', () => {
    const c = juntar(
      { clientas: [clienta('mama@ejemplo.mx', 'Rosa', 'Prueba', '998 111 5530'), clienta('hija@ejemplo.mx', 'Lupe', 'Prueba', '998 111 5530')] },
      { conAlgo: ['mama@ejemplo.mx', 'hija@ejemplo.mx'], existentes: [['mama@ejemplo.mx', { id: 'u1', active: true }]] },
    );
    expect(c.pendientes[0].detalle).toContain('mama@ejemplo.mx ya tiene cuenta en LÜMA');
    expect(c.pendientes[0].detalle).not.toContain('hija@ejemplo.mx ya tiene');
  });

  it('dos cuentas de LÜMA con el mismo correo (una exacta, otra con mayúsculas): revisar a mano', () => {
    const c = juntar(
      { clientas: [clienta('ana@ejemplo.mx', 'Ana', 'Prueba')] },
      {
        conAlgo: ['ana@ejemplo.mx'],
        existentes: [['ana@ejemplo.mx', { id: 'u1', active: true }]],
        parecidas: [luma('u1', 'ana@ejemplo.mx'), luma('u2', 'Ana@ejemplo.mx')],
      },
    );
    expect(c.pendientes).toEqual([expect.objectContaining({ tipo: 'correo_en_mayusculas', clave: 'ana@ejemplo.mx' })]);
    expect(c.pendientes[0].detalle).toContain('revisar a mano');
    expect(c.pendientes[0].detalle).not.toContain('Corregir datos');
    expect(c.alumnas.get('ana@ejemplo.mx')!.existente).toEqual({ id: 'u1', active: true });
  });
});
