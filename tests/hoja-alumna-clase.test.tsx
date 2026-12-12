import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/panel/clases/actions', () => ({ alumnaDeLaClaseAction: vi.fn() }));
// Alumnas 15: el registro ya carga sus componentes (y con ellos sus acciones de servidor).
vi.mock('@/app/panel/alumnas/actions', () => ({ alumnaPorCorreoAction: vi.fn(), darDeAltaAction: vi.fn(), fichaAlumnaAction: vi.fn(), paquetesParaVenderAction: vi.fn(), recibirAlumnaAction: vi.fn() }));

import { CuerpoAlumnaClase, accionesDeAlumna, claveDePedida, seguirPedida } from '@/components/panel/hoja-alumna-clase';
import type { AlumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import type { EntradasDeAlumnas } from '@/lib/panel/entradas-alumnas';
import { ligasDeTelefono } from '@/lib/panel/telefono';

const datos: AlumnaDeLaClase = {
  reserva: { id: 'b1', status: 'reservada', reformer: { number: 3, label: '' } },
  alumna: { id: 's1', name: 'Ivonne', lastName: 'Cruz', image: null },
  telefono: '+52 998 214 5530',
  paquete: { name: 'Paquete de 8 clases', classes: 8, quedan: 6, expiresOn: '2026-12-20', vencido: false },
  salud: { lesion: 'Cuida la rodilla izquierda.', embarazo: false, emergencia: null },
  notaAlumna: null,
  puede: { cancelar: 'a_tiempo', regresar: false, ficha: true },
};
const vacias: EntradasDeAlumnas = { suFicha: null, Cambiarla: null, VenderYReservar: null, AlumnaNueva: null, LlegoSinReserva: null };
const llenas: EntradasDeAlumnas = { ...vacias, suFicha: (id) => `/panel/alumnas/${id}`, Cambiarla: () => null };
const nada = () => {};
const cuerpo = (over: Partial<Parameters<typeof CuerpoAlumnaClase>[0]> = {}) =>
  renderToStaticMarkup(<CuerpoAlumnaClase lectura={{ tipo: 'lista', datos }} pila="Ivonne" acciones={[]} entradas={vacias} alTocar={nada} alReintentar={nada} {...over} />);

describe('la alumna desde la clase', () => {
  it('cargando: con forma; error: el texto e «Intentar de nuevo»', () => {
    expect(cuerpo({ lectura: { tipo: 'cargando' } })).toContain('role="status"');
    const html = cuerpo({ lectura: { tipo: 'error', mensaje: 'No encontramos esa reserva.' } });
    expect(html).toMatch(/role="alert"[\s\S]*No encontramos esa reserva\./);
    expect(html).toContain('Intentar de nuevo');
  });

  it('su paquete dibujado: cuántas le quedan, cuándo vence y la barra', () => {
    const html = cuerpo();
    expect(html).toContain('Le quedan 6 de 8 clases');
    expect(html).toContain('Vence el 20 dic');
    expect(html).toContain('width:75%');
  });

  it('Ilimitado: su nombre, sin barra; vencido: «Venció»', () => {
    const html = cuerpo({ lectura: { tipo: 'lista', datos: { ...datos, paquete: { name: 'Ilimitado mensual', classes: null, quedan: null, expiresOn: '2026-12-01', vencido: true } } } });
    expect(html).toContain('Ilimitado mensual');
    expect(html).toContain('Venció el 1 dic');
    expect(html).not.toContain('width:');
  });

  it('con una clase, en singular; sin clases, la barra vacía', () => {
    const con = (classes: number, quedan: number) => cuerpo({ lectura: { tipo: 'lista', datos: { ...datos, paquete: { ...datos.paquete, classes, quedan } } } });
    expect(con(8, 1)).toContain('Le queda 1 de 8 clases');
    expect(con(1, 0)).toContain('Le quedan 0 de 1 clase<');
    expect(con(1, 0)).toContain('width:0%');
    // Con una regresada puede tener más que las del paquete: la barra no se sale.
    expect(con(8, 9)).toContain('width:100%');
  });

  it('la salud solo si llega', () => {
    expect(cuerpo()).toContain('Algo que cuidar.');
    expect(cuerpo({ lectura: { tipo: 'lista', datos: { ...datos, salud: null } } })).not.toContain('Algo que cuidar.');
  });

  it('la salud, escrita como en la lista, y a quién llamar aunque falte su nombre o su teléfono', () => {
    const con = (salud: AlumnaDeLaClase['salud']) => cuerpo({ lectura: { tipo: 'lista', datos: { ...datos, salud } } });
    expect(con({ lesion: 'Rodilla derecha', embarazo: true, emergencia: null })).toContain('Rodilla derecha · Embarazo');
    const soloLlamar = con({ lesion: null, embarazo: false, emergencia: { nombre: 'Iván', telefono: '+52 998 300 1166' } });
    // El número no se parte entre dos renglones.
    expect(soloLlamar).toMatch(/Si pasa algo: Iván · <span class="whitespace-nowrap">998 300 1166<\/span>/);
    expect(soloLlamar).not.toContain('Algo que cuidar.');
    expect(con({ lesion: null, embarazo: false, emergencia: { nombre: '', telefono: '+52 998 300 1166' } })).toMatch(/Si pasa algo: <span[^>]*>998 300 1166</);
    expect(con({ lesion: null, embarazo: false, emergencia: { nombre: 'Iván', telefono: '' } })).toMatch(/Si pasa algo: Iván</);
  });

  it('el teléfono con llamar y WhatsApp; la coach no lo ve (llega null)', () => {
    const html = cuerpo();
    // A la vista, sin la lada si es de México, como en el resto de la app.
    expect(html).toContain('>998 214 5530<');
    expect(html).toContain('href="tel:+529982145530"');
    expect(html).toContain('href="https://wa.me/529982145530"');
    expect(html).toContain('aria-label="Llamarle a Ivonne"');
    expect(html).toContain('aria-label="Escribirle a Ivonne por WhatsApp"');
    expect(cuerpo({ lectura: { tipo: 'lista', datos: { ...datos, telefono: null } } })).not.toContain('Llamarle');
  });

  it('los círculos que tocan: «Su ficha» liga a la ficha; «Cancelar reserva» en rojo', () => {
    const html = cuerpo({ acciones: ['cambiar', 'ficha', 'cancelar'], entradas: llenas });
    expect(html).toMatch(/Cambiarla[\s\S]*Su ficha[\s\S]*Cancelar reserva/);
    expect(html).toContain('href="/panel/alumnas/s1"');
    expect(html).toMatch(/text-irreversible[\s\S]*Cancelar reserva/);
  });
});

describe('qué se le puede hacer', () => {
  const base = { datos, attendance: null, hayCancelar: true, puedeCambiar: true } as const;
  it('con las entradas vacías no sale «Su ficha» ni «Cambiarla»', () => {
    expect(accionesDeAlumna({ ...base, entradas: vacias })).toEqual(['cancelar']);
  });
  it('con las entradas puestas, las tres en su orden', () => {
    expect(accionesDeAlumna({ ...base, entradas: llenas })).toEqual(['cambiar', 'ficha', 'cancelar']);
  });
  it('marcada «Llegó»: ni cancelar ni cambiarla', () => {
    expect(accionesDeAlumna({ ...base, attendance: 'llego', entradas: llenas })).toEqual(['ficha']);
  });
  it('sin el paso de cancelar, o si el servidor dice que no, no hay «Cancelar reserva»', () => {
    expect(accionesDeAlumna({ ...base, hayCancelar: false, entradas: vacias })).toEqual([]);
    expect(accionesDeAlumna({ ...base, datos: { ...datos, puede: { ...datos.puede, cancelar: null } }, entradas: vacias })).toEqual([]);
  });
  it('sin ver alumnas, sin «Su ficha» aunque exista', () => {
    expect(accionesDeAlumna({ ...base, datos: { ...datos, puede: { ...datos.puede, ficha: false } }, entradas: llenas })).toEqual(['cambiar', 'cancelar']);
  });
  it('«Cambiarla» solo a tiempo: ya tarde, o si el servidor dice que no se cancela, no sale (cambio aceptado 26)', () => {
    expect(accionesDeAlumna({ ...base, datos: { ...datos, puede: { ...datos.puede, cancelar: 'tarde' } }, entradas: llenas })).toEqual(['ficha', 'cancelar']);
    expect(accionesDeAlumna({ ...base, datos: { ...datos, puede: { ...datos.puede, cancelar: null } }, entradas: llenas })).toEqual(['ficha']);
  });
});

describe('las ligas del teléfono', () => {
  it('con lada, sin lada, sin teléfono y uno que no parece teléfono', () => {
    expect(ligasDeTelefono('+52 998 214 5530')).toEqual({ texto: '998 214 5530', llamar: 'tel:+529982145530', whatsapp: 'https://wa.me/529982145530' });
    expect(ligasDeTelefono('998 214 5530')).toEqual({ texto: '998 214 5530', llamar: 'tel:9982145530', whatsapp: 'https://wa.me/529982145530' });
    expect(ligasDeTelefono(null)).toBeNull();
    expect(ligasDeTelefono('12')).toBeNull();
  });
  it('números raros: con lada de otro país, como los escribe WhatsApp y con los prefijos de antes', () => {
    const mexico = { texto: '998 214 5530', llamar: 'tel:+529982145530', whatsapp: 'https://wa.me/529982145530' };
    for (const v of ['529982145530', '+52 1 998 214 5530', '5219982145530', '044 998 214 5530', '01 998 214 5530', '0052 998 214 5530', '(+52) 998-214-5530']) expect(ligasDeTelefono(v)).toEqual(mexico);
    // 10 dígitos con su lada: no se les pone la de México.
    expect(ligasDeTelefono('+45 12 34 56 78')).toEqual({ texto: '+45 12345678', llamar: 'tel:+4512345678', whatsapp: 'https://wa.me/4512345678' });
    expect(ligasDeTelefono('+1 305 555 0123')).toEqual({ texto: '+1 305 555 0123', llamar: 'tel:+13055550123', whatsapp: 'https://wa.me/13055550123' });
  });
  it('incompleto: se puede llamar, sin WhatsApp; dos números: el primero; demasiados dígitos: nada', () => {
    expect(ligasDeTelefono('214 5530')).toEqual({ texto: '214 5530', llamar: 'tel:2145530', whatsapp: null });
    expect(ligasDeTelefono('+52 998 214')).toEqual({ texto: '+52 998 214', llamar: 'tel:+52998214', whatsapp: null });
    expect(ligasDeTelefono('998 214 5530 / 998 111 2222')).toEqual({ texto: '998 214 5530', llamar: 'tel:9982145530', whatsapp: 'https://wa.me/529982145530' });
    expect(ligasDeTelefono('998214553099811122')).toBeNull();
    expect(ligasDeTelefono('')).toBeNull();
  });
  it('lo que se ve es lo que se marca, aunque esté guardado con algo más', () => {
    const suNumero = { texto: '998 214 5530', llamar: 'tel:9982145530', whatsapp: 'https://wa.me/529982145530' };
    for (const v of ['998 214 5530 ext 12', 'Casa 2: 998 214 5530', 'Cel. (998) 214 5530']) expect(ligasDeTelefono(v)).toEqual(suNumero);
    const html = cuerpo({ lectura: { tipo: 'lista', datos: { ...datos, telefono: '998 214 5530 ext 12' } } });
    expect(html).toContain('>998 214 5530<');
    expect(html).toContain('href="tel:9982145530"');
  });
});

describe('qué se lee', () => {
  const cerrada = { open: false, ids: null, vez: 0 };
  it('cerrada no pide nada; al abrir, sí; al cerrar se queda lo leído mientras baja', () => {
    expect(seguirPedida(cerrada, false, 'c1|b1')).toBe(cerrada);
    expect(claveDePedida(cerrada, 'c1|b1')).toBeNull();
    const abierta = seguirPedida(cerrada, true, 'c1|b1');
    expect(claveDePedida(abierta, 'c1|b1')).toBe('c1|b1|1');
    expect(seguirPedida(abierta, true, 'c1|b1')).toBe(abierta);
    const bajando = seguirPedida(abierta, false, 'c1|b1');
    expect(claveDePedida(bajando, 'c1|b1')).toBe('c1|b1|1');
    // Al volver a abrir se lee otra vez: su paquete o su salud pudieron cambiar.
    expect(claveDePedida(seguirPedida(bajando, true, 'c1|b1'), 'c1|b1')).toBe('c1|b1|2');
  });
  it('otra reserva con la hoja abierta es otra lectura; cerrada, no enseña lo de la anterior', () => {
    const abierta = seguirPedida(cerrada, true, 'c1|b1');
    const otra = seguirPedida(abierta, true, 'c1|b2');
    expect(otra).not.toBe(abierta);
    expect(claveDePedida(otra, 'c1|b2')).toBe('c1|b2|2');
    const bajando = seguirPedida(abierta, false, 'c1|b2');
    expect(claveDePedida(bajando, 'c1|b2')).toBeNull();
  });
});
