import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { centavosDeTexto, crearClienteAcuity, horaIso, NoEncontradoAcuity, sacarDelApi, type ClienteAcuity } from '@/lib/acuity/desde-api';
import { escribirCsv } from '@/lib/acuity/csv';
import { ErrorAcuity } from '@/lib/acuity/errores';
import { ENCABEZADOS, leerDatos } from '@/lib/acuity/formato';

const EXPORTADO = '2026-12-29T21:00:00-05:00';
const CORTE = '2026-12-30';

/** Respuestas inventadas con la forma de la referencia del API de Acuity. */
const TIPOS = [
  { id: 11, name: 'Reformer grupal', type: 'class' },
  { id: 12, name: 'Reformer intro', type: 'class' },
  { id: 20, name: 'Privada', type: 'service' },
];
const PRODUCTOS = [
  { id: 1, name: 'Paquete 8 clases', type: 'appointments' },
  { id: 2, name: 'Ilimitado mensual', type: 'appointments' },
];
const CERTIFICADOS = [
  {
    id: 501, certificate: 'P-1', productID: 1, orderID: 9001, appointmentTypeIDs: [11, 12, 20],
    remainingCounts: { '11': 3, '12': 2, '20': 1 }, remainingMinutes: null, type: 'appointments',
    expiration: '2027-01-30', name: 'Ana Ruiz', email: 'ana@ejemplo.mx',
  },
  {
    id: 502, certificate: 'U-1', productID: 2, orderID: null, appointmentTypeIDs: [11],
    remainingCounts: { '11': 99 }, remainingMinutes: null, type: 'appointments',
    expiration: null, name: 'Bea Soto', email: 'bea@ejemplo.mx',
  },
];
const ORDENES: Record<string, unknown> = { '9001': { id: 9001, time: '2026-12-01 10:22', email: 'ana@ejemplo.mx' } };
const CITA = {
  id: 7001, firstName: 'Ana', lastName: 'Ruiz', phone: '9981234567', email: 'ana@ejemplo.mx',
  date: 'January 5, 2027', time: '8:00am', datetime: '2027-01-05T08:00:00-0500',
  datetimeCreated: '2026-12-02T20:31:53-0600', dateCreated: 'December 2, 2026',
  type: 'Reformer grupal', appointmentTypeID: 11, calendar: 'Cami', certificate: 'P-1',
  paid: 'yes', amountPaid: '0.00', canceled: false, classID: 1, timezone: 'America/Cancun',
};
const CITA_2 = {
  ...CITA, id: 7002, firstName: 'Cora', lastName: 'Paz', phone: '', email: 'cora@ejemplo.mx',
  datetime: '2027-01-12T19:00:00-0600', certificate: null, paid: 'no', amountPaid: '350.50', canceled: true,
  type: 'Privada', appointmentTypeID: 20, calendar: 'José',
};

function clienteFalso(citas: unknown[] = [CITA, CITA_2]) {
  const llamadas: { path: string; query: Record<string, string> }[] = [];
  const cliente: ClienteAcuity = {
    async get(p, query) {
      llamadas.push({ path: p, query });
      if (p === '/appointment-types') return TIPOS;
      if (p === '/products') return PRODUCTOS;
      if (p === '/certificates') return CERTIFICADOS;
      if (p.startsWith('/orders/')) return ORDENES[p.slice('/orders/'.length)];
      if (p === '/appointments') {
        return citas.filter((c) => {
          const dia = String((c as { datetime: string }).datetime).slice(0, 10);
          return dia >= query.minDate && dia <= query.maxDate;
        });
      }
      throw new Error(`ruta inesperada ${p}`);
    },
  };
  return { cliente, llamadas };
}

const sacar = (c = clienteFalso().cliente, hasta = '2027-02-28', ilimitados: string[] = ['Ilimitado mensual']) =>
  sacarDelApi(c, CORTE, hasta, { tiposGrupo: ['Reformer grupal', 'Reformer intro'], exportadoEl: EXPORTADO, ilimitados });

describe('centavos y horas, como texto', () => {
  it('pasa el monto a centavos sin flotantes', () => {
    expect(centavosDeTexto('350.00')).toBe(35000);
    expect(centavosDeTexto('350.5')).toBe(35050);
    expect(centavosDeTexto('0')).toBe(0);
    expect(centavosDeTexto('1,350.00')).toBe(135000);
    expect(centavosDeTexto('0.29')).toBe(29);
    expect(centavosDeTexto('')).toBe(0);
    expect(() => centavosDeTexto('3.505')).toThrow(ErrorAcuity);
    expect(() => centavosDeTexto('-5.00')).toThrow(ErrorAcuity);
  });
  it('pone los dos puntos a la zona', () => {
    expect(horaIso('2026-12-02T20:31:53-0600')).toBe('2026-12-02T20:31:53-06:00');
    expect(horaIso('2026-12-02T20:31:53-05:00')).toBe('2026-12-02T20:31:53-05:00');
    expect(horaIso('2026-12-02T20:31:53+0000')).toBe('2026-12-02T20:31:53+00:00');
    expect(horaIso('ayer')).toBeNull();
  });
});

describe('sacarDelApi', () => {
  it('convierte cada campo con los encabezados del formato', async () => {
    const r = await sacar();
    expect(Object.keys(r.paquetes[0])).toEqual([...ENCABEZADOS.paquetes]);
    expect(Object.keys(r.reservas[0])).toEqual([...ENCABEZADOS.reservas]);
    expect(Object.keys(r.clientas[0])).toEqual([...ENCABEZADOS.clientas]);
    expect(r.paquetes[0]).toEqual({
      codigo: 'P-1', correo: 'ana@ejemplo.mx', nombre_de_quien: 'Ana Ruiz', producto: 'Paquete 8 clases',
      restantes: '5', vence_el: '2027-01-30', comprado_el: '2026-12-01', tipos: 'Reformer grupal|Reformer intro',
      exportado_el: EXPORTADO,
    });
    expect(r.paquetes[1]).toMatchObject({ codigo: 'U-1', restantes: 'ilimitado', vence_el: '', comprado_el: '' });
    expect(r.reservas[0]).toEqual({
      id_acuity: '7001', correo: 'ana@ejemplo.mx', nombre: 'Ana', apellido: 'Ruiz', telefono: '9981234567',
      inicio: '2027-01-05 08:00', tipo: 'Reformer grupal', coach: 'Cami', codigo: 'P-1', pagada: 'si',
      pagado_en_linea: '0', reservada_el: '2026-12-02T20:31:53-06:00', cancelada: 'no', exportado_el: EXPORTADO,
    });
    expect(r.reservas[1]).toMatchObject({ codigo: '', pagada: 'no', pagado_en_linea: '35050', cancelada: 'si', tipo: 'Privada' });
    expect(r.clientas).toEqual([
      { correo: 'ana@ejemplo.mx', nombre: 'Ana', apellido: 'Ruiz', telefono: '9981234567' },
      { correo: 'cora@ejemplo.mx', nombre: 'Cora', apellido: 'Paz', telefono: '' },
      { correo: 'bea@ejemplo.mx', nombre: 'Bea Soto', apellido: '', telefono: '' },
    ]);
  });

  it('lleva a Cancún la hora con -0500 y con -0600', async () => {
    const r = await sacar();
    expect(r.reservas.map((x) => x.inicio)).toEqual(['2027-01-05 08:00', '2027-01-12 20:00']);
  });

  it('suma remainingCounts solo de los tipos de grupo y avisa del saldo en otros', async () => {
    const r = await sacar();
    expect(r.paquetes[0].restantes).toBe('5');
    expect(r.avisos.join('\n')).toContain('P-1');
    expect(r.avisos.join('\n')).toContain('Privada');
  });

  it('pagina por semanas desde el corte hasta el último día, sin repetir citas', async () => {
    const { cliente, llamadas } = clienteFalso([CITA, CITA]);
    const r = await sacar(cliente, '2027-01-20');
    const semanas = llamadas.filter((l) => l.path === '/appointments');
    expect(semanas[0].query).toMatchObject({ minDate: '2026-12-30', maxDate: '2027-01-05', showall: 'true' });
    expect(semanas.at(-1)?.query).toMatchObject({ minDate: '2027-01-20', maxDate: '2027-01-20' });
    expect(semanas).toHaveLength(4);
    expect(r.reservas).toHaveLength(1);
  });

  it('se niega si un tipo de grupo no existe en Acuity', async () => {
    const p = sacarDelApi(clienteFalso().cliente, CORTE, '2027-01-10', { tiposGrupo: ['Barre'], exportadoEl: EXPORTADO });
    await expect(p).rejects.toThrow(/Barre/);
  });

  it('lo que escribe lo lee leerDatos sin errores (ida y vuelta)', async () => {
    const r = await sacar();
    const carpeta = await mkdtemp(path.join(os.tmpdir(), 'acuity-api-'));
    const csv = (nombre: string, enc: readonly string[], filas: Record<string, string>[]) =>
      writeFile(path.join(carpeta, nombre), escribirCsv([...enc], filas));
    await csv('clientas.csv', ENCABEZADOS.clientas, r.clientas);
    await csv('paquetes.csv', ENCABEZADOS.paquetes, r.paquetes);
    await csv('reservas.csv', ENCABEZADOS.reservas, r.reservas);
    await csv('mapa-paquetes.csv', ENCABEZADOS.mapa, [
      { producto: 'Paquete 8 clases', tipo_luma: '8', nombre_en_luma: '' },
      { producto: 'Ilimitado mensual', tipo_luma: 'ilimitado', nombre_en_luma: '' },
    ]);
    await csv('decisiones.csv', ENCABEZADOS.decisiones, [{ caso: 'tipo_grupo', clave: 'Reformer grupal', decision: '', dato: '' }]);
    const d = await leerDatos(carpeta);
    expect(d.exportadoEl).toBe(EXPORTADO);
    expect(d.paquetes.map((p) => p.restantes)).toEqual([5, 'ilimitado']);
    expect(d.reservas[0]).toMatchObject({ fecha: '2027-01-05', hora: '08:00', pagadoEnLineaCents: 0 });
  });
});

describe('el cliente del API', () => {
  const respuesta = (status: number, cuerpo: unknown = []) =>
    new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } });

  it('solo hace GET con Basic y reintenta una vez tras un 429', async () => {
    const pedidos: { url: string; init?: RequestInit }[] = [];
    const esperas: number[] = [];
    const respuestas = [respuesta(429), respuesta(200, [{ id: 1 }])];
    const cliente = crearClienteAcuity({
      userId: 'u1', apiKey: 'k1',
      fetch: async (url, init) => {
        pedidos.push({ url: String(url), init });
        return respuestas.shift()!;
      },
      esperar: async (ms) => void esperas.push(ms),
    });
    expect(await cliente.get('/certificates', { a: 'b' })).toEqual([{ id: 1 }]);
    expect(pedidos).toHaveLength(2);
    expect(pedidos[0].url).toBe('https://acuityscheduling.com/api/v1/certificates?a=b');
    expect(pedidos[0].init?.method).toBe('GET');
    expect(new Headers(pedidos[0].init?.headers).get('authorization')).toBe(`Basic ${Buffer.from('u1:k1').toString('base64')}`);
    expect(esperas.some((ms) => ms >= 1000)).toBe(true);
  });

  it('con dos 429 seguidos se detiene con ErrorAcuity', async () => {
    const cliente = crearClienteAcuity({
      userId: 'u1', apiKey: 'k1', fetch: async () => respuesta(429), esperar: async () => {},
    });
    await expect(cliente.get('/products', {})).rejects.toBeInstanceOf(ErrorAcuity);
  });

  it('no pasa de 5 consultas por segundo', async () => {
    let reloj = 0;
    const esperas: number[] = [];
    const cliente = crearClienteAcuity({
      userId: 'u1', apiKey: 'k1', fetch: async () => respuesta(200),
      esperar: async (ms) => {
        esperas.push(ms);
        reloj += ms;
      },
      ahora: () => reloj,
    });
    for (let i = 0; i < 3; i++) await cliente.get('/products', {});
    expect(esperas).toEqual([200, 200]);
  });
});

describe('lo que la revisión pidió exigir', () => {
  type Cambios = { certificados?: unknown[]; citas?: unknown[]; ordenes?: (id: string) => unknown };
  function cliente(c: Cambios = {}): ClienteAcuity {
    return {
      async get(p, query) {
        if (p === '/appointment-types') return TIPOS;
        if (p === '/products') return PRODUCTOS;
        if (p === '/certificates') return c.certificados ?? CERTIFICADOS;
        if (p.startsWith('/orders/')) return (c.ordenes ?? ((id) => ORDENES[id]))(p.slice('/orders/'.length));
        if (p === '/appointments') {
          return (c.citas ?? [CITA]).filter((x) => {
            const dia = String((x as { datetime: string }).datetime).slice(0, 10);
            return dia >= query.minDate && dia <= query.maxDate;
          });
        }
        throw new Error(`ruta inesperada ${p}`);
      },
    };
  }
  const con = (c: Cambios, ilimitados = ['Ilimitado mensual'], hasta = '2027-02-28') => sacar(cliente(c), hasta, ilimitados);
  const cert = (cambios: Record<string, unknown>) => [{ ...CERTIFICADOS[0], ...cambios }];

  it('un conteo que no es entero se detiene con el código', async () => {
    await expect(con({ certificados: cert({ remainingCounts: { '11': '3', '12': '2' } }) })).rejects.toThrow(/P-1/);
    await expect(con({ certificados: cert({ remainingCounts: { '11': -1 } }) })).rejects.toBeInstanceOf(ErrorAcuity);
  });

  it('avisa si el saldo está en más de un tipo de grupo (puede ser la misma bolsa)', async () => {
    const r = await con({ certificados: cert({ remainingCounts: { '11': 8, '12': 8 } }) });
    expect(r.paquetes[0].restantes).toBe('16');
    expect(r.avisos.join('\n')).toMatch(/P-1.*cuadrar contra la pantalla de Acuity en el ensayo/);
  });

  it('una cita sin canceled, o con otro valor, se detiene', async () => {
    const sinCampo: Record<string, unknown> = { ...CITA };
    delete sinCampo.canceled;
    await expect(con({ citas: [sinCampo] })).rejects.toThrow(/7001/);
    await expect(con({ citas: [{ ...CITA, canceled: 'quizá' }] })).rejects.toThrow(/7001/);
    const r = await con({ citas: [{ ...CITA, canceled: 'false' }] });
    expect(r.reservas[0].cancelada).toBe('no');
  });

  it('un producto de --ilimitados que no existe se detiene', async () => {
    await expect(con({}, ['Ilimitado mensul'])).rejects.toThrow(/Ilimitado mensul/);
  });

  it('avisa del código de una cita que no vino en /certificates', async () => {
    const r = await con({ citas: [{ ...CITA, certificate: 'X-9' }] });
    expect(r.avisos.join('\n')).toContain('X-9');
  });

  it('comprado_el con zona se lleva a Cancún', async () => {
    const r = await con({ ordenes: () => ({ id: 9001, time: '2026-12-02T03:00:00+0000' }) });
    expect(r.paquetes[0].comprado_el).toBe('2026-12-01');
  });

  it('un pedido que no existe da aviso y comprado_el vacío', async () => {
    const r = await con({
      certificados: [...CERTIFICADOS, { ...CERTIFICADOS[0], certificate: 'P-2', orderID: 9002 }],
      ordenes: (id) => {
        if (id === '9002') throw new NoEncontradoAcuity('/orders/9002');
        return ORDENES[id];
      },
    });
    expect(r.paquetes[0].comprado_el).toBe('2026-12-01');
    expect(r.paquetes[2].comprado_el).toBe('');
    expect(r.avisos.join('\n')).toContain('El pedido 9002 no existe en Acuity (código P-2)');
  });

  it('si todos los pedidos dan 404, la ruta no existe: se detiene', async () => {
    const p = con({
      ordenes: (id) => {
        throw new NoEncontradoAcuity(`/orders/${id}`);
      },
    });
    await expect(p).rejects.toThrow(/no existe o no responde/);
  });

  it('un 500 en un pedido o un 404 en /certificates detienen todo', async () => {
    const quinientos = con({
      ordenes: () => {
        throw new ErrorAcuity(['Acuity contestó 500 en /orders/9001.']);
      },
    });
    await expect(quinientos).rejects.toThrow(/500/);
    const base = cliente();
    const sinCodigos: ClienteAcuity = {
      async get(p, q) {
        if (p === '/certificates') throw new NoEncontradoAcuity('/certificates');
        return base.get(p, q);
      },
    };
    await expect(sacar(sinCodigos)).rejects.toBeInstanceOf(NoEncontradoAcuity);
  });

  it('remainingCounts vacío es como null; un arreglo con datos se detiene', async () => {
    for (const vacio of [{}, []]) {
      const r = await con({ certificados: cert({ remainingCounts: vacio }) });
      expect(r.paquetes[0].restantes).toBe('0');
      expect(r.avisos.join('\n')).toContain('El código P-1 no trae clases contadas');
    }
    const ilim = await con({ certificados: [{ ...CERTIFICADOS[1], remainingCounts: {} }] });
    expect(ilim.paquetes[0].restantes).toBe('ilimitado');
    expect(ilim.avisos.join('\n')).not.toContain('no trae clases contadas');
    await expect(con({ certificados: cert({ remainingCounts: [5] }) })).rejects.toThrow(/P-1/);
  });

  it('sin datetimeCreated usa el día de dateCreated y avisa', async () => {
    const sinHora: Record<string, unknown> = { ...CITA };
    delete sinHora.datetimeCreated;
    const r = await con({ citas: [sinHora] });
    expect(r.reservas[0].reservada_el).toBe('2026-12-02T00:00:00-05:00');
    expect(r.avisos.join('\n')).toContain('7001');
  });

  it('avisa de los códigos por minutos y de los que no traen conteos', async () => {
    const r = await con({
      certificados: [
        { ...CERTIFICADOS[0], type: 'minutes', remainingCounts: null, remainingMinutes: 120 },
        { ...CERTIFICADOS[0], certificate: 'P-2', remainingCounts: null },
      ],
    });
    const avisos = r.avisos.join('\n');
    expect(avisos).toMatch(/P-1.*minutes/);
    expect(avisos).toContain('P-2');
  });

  it('una semana con 1000 citas o más se detiene (puede venir cortada)', async () => {
    const mil = Array.from({ length: 1000 }, (_, i) => ({ ...CITA, id: 10_000 + i }));
    await expect(con({ citas: mil }, undefined, '2027-01-10')).rejects.toThrow(/cortada/);
  });

  it('una cita que sale en dos semanas va una vez', async () => {
    const cuenta = { n: 0 };
    const c = cliente();
    const doble: ClienteAcuity = {
      async get(p, q) {
        if (p === '/appointments') return cuenta.n++ < 2 ? [CITA] : [];
        return c.get(p, q);
      },
    };
    const r = await sacar(doble, '2027-01-20');
    expect(r.reservas).toHaveLength(1);
  });
});

describe('el cliente con un 404', () => {
  it('lo convierte en NoEncontradoAcuity', async () => {
    const cliente = crearClienteAcuity({
      userId: 'u1', apiKey: 'k1', esperar: async () => {},
      fetch: async () => new Response('{}', { status: 404 }),
    });
    await expect(cliente.get('/orders/1', {})).rejects.toBeInstanceOf(NoEncontradoAcuity);
  });
});
