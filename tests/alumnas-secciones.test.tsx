import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// Las acciones leen la base y el contexto es de la página: aquí solo se prueba lo que se pinta.
vi.mock('@/app/panel/alumnas/actions', () => ({ historialAlumnaAction: vi.fn(), guardarNotaAlumnaAction: vi.fn(), corregirDatosAction: vi.fn() }));
vi.mock('@/app/panel/alumnas/contexto', () => ({ useHojasDeAlumnas: () => ({ abrir: () => {}, cerrar: () => {} }), useContextoDeAlumnas: () => ({ ficha: null }) }));
vi.mock('@/components/panel/listo', () => ({ avisarListo: vi.fn() }));

import { CuerpoDatos } from '@/app/panel/alumnas/ficha-datos';
import { ListaHistorial } from '@/app/panel/alumnas/ficha-historial';
import { CuerpoNota } from '@/app/panel/alumnas/ficha-nota';
import { CampoNota } from '@/app/panel/alumnas/hoja-nota';
import type { Ficha } from '@/lib/equipo/ficha';
import type { RenglonHistorial } from '@/lib/equipo/historial';
import { NOTA_ALUMNA_MAX } from '@/lib/equipo/nota-alumna';
import {
  HISTORIAL_A_LA_VISTA,
  NOTA_MAX_LETRAS,
  cambiosDeDatos,
  campoDelError,
  contadorDeNota,
  cuandoPaso,
  cumpleanos,
  datosDeLaFicha,
  huellaDeFicha,
  ICONO_DE_RENGLON,
  letrasDeNota,
  notaCambio,
} from '@/lib/panel/alumnas/secciones';

const ficha = (o: Record<string, unknown> = {}) =>
  ({
    alumna: { id: 'a1', name: 'Sofía', lastName: 'Herrera', email: 'sofia@prueba.mx', phone: '+52 998 111 5530', birthDate: '1995-05-03', memberSince: '2024-03-15', image: null },
    salud: null,
    nota: null,
    puede: { reservar: true, vender: true, cortesia: true, ajustar: true, devolver: true, devolverVencido: true, nota: true, datos: true },
    paquete: null,
    enFila: [],
    porEmpezar: [],
    clases: { proximas: [], pasadas: [] },
    clasesTomadas: 0,
    ...o,
  }) as unknown as Ficha;

// 15:00 de Cancún del miércoles 9 de diciembre (Cancún va 5 horas detrás de UTC).
const AHORA = new Date('2026-12-09T20:00:00Z');
/** El día de Cancún de la ficha (`Ficha.hoy`): «hoy» y «ayer» se cuentan contra él, no contra el reloj del navegador. */
const HOY = '2026-12-09';
const renglones = (n: number): RenglonHistorial[] =>
  Array.from({ length: n }, (_, i) => ({ id: `r${i}`, tipo: 'reserva' as const, titulo: `Reservó la del lun ${i + 1} dic`, numero: '−1', detalle: 'Ella, en su app', cuando: i === 0 ? 'hoy' : `${i} dic` }));
const cuantos = (html: string, pedazo: string) => html.split(pedazo).length - 1;

describe('lo puro de las secciones de la ficha', () => {
  it('la nota se cuenta en letras, como el servidor (un emoji es una), sin los espacios de las orillas', () => {
    expect(NOTA_MAX_LETRAS).toBe(NOTA_ALUMNA_MAX);
    const nota = 'NOTAPRIVADA ' + '💪'.repeat(10) + 'x'.repeat(258);
    expect(nota.length).toBe(290); // unidades de UTF-16: por eso el campo no usa maxLength
    expect(letrasDeNota(nota)).toBe(280);
    expect(letrasDeNota(`  ${nota}  `)).toBe(280);
    expect(letrasDeNota('👩‍👩‍👧')).toBe(5); // como `[...text].length` del servidor
    expect(contadorDeNota(nota)).toEqual({ texto: '280 de 280', pasada: false });
    expect(contadorDeNota(nota + 'y')).toEqual({ texto: 'Te pasaste por 1 letra', pasada: true });
    expect(contadorDeNota(nota + 'yz')).toEqual({ texto: 'Te pasaste por 2 letras', pasada: true });
    expect(contadorDeNota('')).toEqual({ texto: '0 de 280', pasada: false });
  });

  it('la nota cambió solo si cambió lo que se guarda', () => {
    expect(notaCambio(null, '')).toBe(false);
    expect(notaCambio(null, '   ')).toBe(false);
    expect(notaCambio('Hola', ' Hola ')).toBe(false);
    expect(notaCambio('Hola', 'Hola.')).toBe(true);
    expect(notaCambio('Hola', '')).toBe(true);
  });

  it('el ícono de cada renglón sale de su `tipo` (tarea 1), no del texto', () => {
    expect(ICONO_DE_RENGLON).toEqual({
      venta: 'paquete', cortesia: 'paquete', paquete: 'paquete',
      reserva: 'clase', cambio: 'cambio',
      cancelacion: 'cancelada', cancelacion_tarde: 'cancelada', clase_cancelada: 'cancelada',
      pausa: 'devolver', devolucion: 'devolver', ajuste: 'ajuste', deshecho: 'deshecho', alta: 'alta',
    });
  });

  it('cuándo pasó, en el día de Cancún, contra el día de la ficha', () => {
    expect(cuandoPaso(new Date('2026-12-09T15:00:00Z'), HOY)).toBe('hoy');
    expect(cuandoPaso(new Date('2026-12-09T03:00:00Z'), HOY)).toBe('ayer'); // 22:00 del 8 en Cancún
    expect(cuandoPaso(new Date('2026-12-03T17:00:00Z'), HOY)).toBe('3 dic');
    expect(cuandoPaso(new Date('2025-12-03T17:00:00Z'), HOY)).toBe('3 dic 2025');
    // La ficha se leyó el 10 (poco después de medianoche en Cancún) aunque el navegador diga otra cosa: lo del 9 es «ayer».
    expect(cuandoPaso(new Date('2026-12-09T15:00:00Z'), '2026-12-10')).toBe('ayer');
    expect(cuandoPaso(new Date('2026-12-10T05:30:00Z'), '2026-12-10')).toBe('hoy');
  });

  it('cumpleaños sin año', () => {
    expect(cumpleanos('1995-05-03')).toBe('3 de mayo');
    expect(cumpleanos('2001-12-31')).toBe('31 de diciembre');
  });

  it('corregir sus datos manda solo lo que cambió', () => {
    const antes = datosDeLaFicha(ficha().alumna);
    expect(antes).toEqual({ name: 'Sofía', lastName: 'Herrera', phone: '+52 998 111 5530', email: 'sofia@prueba.mx' });
    expect(cambiosDeDatos(antes, { ...antes })).toEqual({});
    expect(cambiosDeDatos(antes, { ...antes, name: ' Sofía ', email: 'SOFIA@prueba.mx', phone: '+52 9981115530' })).toEqual({});
    expect(cambiosDeDatos(antes, { ...antes, lastName: 'Herrera Paz' })).toEqual({ lastName: 'Herrera Paz' });
    expect(cambiosDeDatos(antes, { ...antes, phone: '+52 998 111 5531', email: 'sofi@prueba.mx' })).toEqual({ phone: '+52 998 111 5531', email: 'sofi@prueba.mx' });
    expect(cambiosDeDatos(antes, { ...antes, phone: '' })).toEqual({ phone: '' });
    expect(datosDeLaFicha(ficha({ alumna: { ...ficha().alumna, phone: null } }).alumna).phone).toBe('');
    expect(campoDelError('email')).toBe('email');
    expect(campoDelError('lastName')).toBe('lastName');
    expect(campoDelError('text')).toBeNull();
    expect(campoDelError(undefined)).toBeNull();
  });

  it('la huella cambia cuando cambia algo que sale en «Lo que ha pasado»', () => {
    const conPaquete = (quedan: number) => ficha({ paquete: { id: 'p1', name: 'Paquete 8', classes: 8, startsOn: '2026-12-01', expiresOn: '2026-12-31', vencido: false, quedan, circulos: [] } });
    expect(huellaDeFicha(conPaquete(3))).toBe(huellaDeFicha(conPaquete(3)));
    expect(huellaDeFicha(conPaquete(3))).not.toBe(huellaDeFicha(conPaquete(4)));
    expect(huellaDeFicha(ficha({ nota: { texto: 'a', at: AHORA, por: null } }))).toBe(huellaDeFicha(ficha()));
  });
});

describe('Lo que ha pasado', () => {
  const pintar = (lectura: Parameters<typeof ListaHistorial>[0]['lectura']) => renderToStaticMarkup(<ListaHistorial lectura={lectura} alReintentar={() => {}} />);

  it('cargando con forma de renglón; error con ícono, a la izquierda, e «Intentar de nuevo»; vacío (apartados B, aprobado el 2026-12-12)', () => {
    const carga = pintar({ tipo: 'cargando' });
    expect(carga).toContain('role="status"');
    expect(carga).toContain('aria-busy="true"');
    // Tres renglones, cada uno con su círculo de 40, dos líneas y el número (`b-movs`, «Huesos con forma de renglón»).
    expect(cuantos(carga, 'data-renglon-hueso')).toBe(3);
    expect(cuantos(carga, 'data-hueso')).toBe(12);
    expect(cuantos(carga, 'rounded-full')).toBe(3);
    // El texto del dibujo, no el del servidor (`err`, «No se pudo cargar…»), con su ícono y a la izquierda.
    const error = pintar({ tipo: 'error', mensaje: 'No pudimos conectar. Revisa tu internet e intenta de nuevo.' });
    expect(error).toContain('role="alert"');
    expect(error).toContain('No se pudo cargar. Revisa tu internet y vuelve a intentar.');
    expect(error).not.toContain('No pudimos conectar');
    expect(error).toContain('<svg');
    expect(error).toContain('items-start');
    expect(error).not.toContain('text-center');
    expect(error).toContain('Intentar de nuevo');
    expect(pintar({ tipo: 'lista', datos: [] })).toContain('Todavía no hay movimientos.');
  });

  it('las primeras cuatro y «Ver los N» si hay más', () => {
    expect(HISTORIAL_A_LA_VISTA).toBe(4);
    const seis = pintar({ tipo: 'lista', datos: renglones(6) });
    expect(cuantos(seis, '<li')).toBe(4);
    expect(seis).toContain('Ver los 6');
    expect(seis).toContain('Reservó la del lun 1 dic');
    expect(seis).toContain('Ella, en su app · hoy');
    expect(seis).toContain('Ella, en su app · 1 dic');
    const cuatro = pintar({ tipo: 'lista', datos: renglones(4) });
    expect(cuantos(cuatro, '<li')).toBe(4);
    expect(cuatro).not.toContain('Ver los');
  });

  it('como el dibujo: el título, el número con signo a la derecha y abajo quién y cuándo; sin número ni detalle, solo el cuándo', () => {
    const html = pintar({
      tipo: 'lista',
      datos: [
        { id: 'a', tipo: 'venta', titulo: 'Ximena le vendió 12 clases', numero: '+12', detalle: '$2,100 en efectivo', cuando: 'hoy' },
        { id: 'b', tipo: 'paquete', titulo: 'El estudio le dio Ilimitado', numero: null, detalle: null, cuando: '30 nov' },
      ],
    });
    expect(html).toContain('Ximena le vendió 12 clases');
    expect(html).toContain('$2,100 en efectivo · hoy');
    expect(html).toMatch(/<b class="[^"]*font-heading[^"]*">\+12<\/b>/);
    expect(html).toContain('>30 nov<');
    expect(cuantos(html, 'font-heading')).toBe(1);
  });
});

describe('La nota del equipo', () => {
  it('sin nota: «Sin nota todavía.» y «Escribir una nota»; con nota: el texto y «Cambiar la nota»', () => {
    const vacia = renderToStaticMarkup(<CuerpoNota ficha={ficha()} alCambiar={() => {}} />);
    expect(vacia).toContain('Nota del equipo');
    expect(vacia).toContain('Sin nota todavía.');
    expect(vacia).toContain('Escribir una nota');
    const con = renderToStaticMarkup(<CuerpoNota ficha={ficha({ nota: { texto: 'Prefiere el lugar 1.', at: AHORA, por: 'Ximena' } })} alCambiar={() => {}} />);
    expect(con).toContain('Prefiere el lugar 1.');
    expect(con).toContain('Cambiar la nota');
    expect(con).toContain('@min-[56rem]:line-clamp-2'); // solo en la columna de computadora (el contenedor de `AlumnasVista`)
    expect(con).toMatch(/<h3[^>]*id="nota-del-equipo"/); // bajo el nombre de la alumna (`h2`, tarea 7)
    // Su renglón chico, solo en celular (en la columna de computadora no va, como el dibujo); nunca menciona a Gerencia
    // (el usuario, 2026-12-12).
    expect(con).toMatch(/<small[^>]*@min-\[56rem\]:hidden[^>]*>Su coach la ve en su clase\. La alumna no la ve\.<\/small>/);
    expect(con).not.toContain('Gerencia');
  });

  it('sin nota y sin poder escribirla, la tarjeta no sale (apartados C, punto 6, aprobado el 2026-12-12)', () => {
    expect(renderToStaticMarkup(<CuerpoNota ficha={ficha({ nota: null, puede: { ...ficha().puede, nota: false } })} alCambiar={() => {}} />)).toBe('');
  });

  it('sin permiso de la nota: se ve completa y no se cambia', () => {
    const html = renderToStaticMarkup(<CuerpoNota ficha={ficha({ nota: { texto: 'Prefiere el lugar 1.', at: AHORA, por: null }, puede: { ...ficha().puede, nota: false } })} alCambiar={() => {}} />);
    expect(html).toContain('Prefiere el lugar 1.');
    expect(html).not.toContain('Cambiar la nota');
    expect(html).not.toContain('Escribir una nota');
    expect(html).not.toContain('line-clamp');
  });

  it('el campo: contador, el renglón de salud y, pasada de 280, inválido', () => {
    const nota = 'x'.repeat(280);
    const bien = renderToStaticMarkup(<CampoNota texto={nota} alCambiar={() => {}} pie error={false} />);
    expect(bien).toContain('Solo la ve el equipo');
    expect(bien).toContain('280 de 280');
    expect(bien).toContain('Su coach la ve en su clase, para conocerla mejor.');
    expect(bien).not.toContain('Gerencia');
    expect(bien).not.toContain('aria-invalid="true"'); // la clase del campo trae `aria-invalid:`; el atributo no
    const pasada = renderToStaticMarkup(<CampoNota texto={nota + '💪'} alCambiar={() => {}} pie error={false} />);
    expect(pasada).toContain('Te pasaste por 1 letra');
    expect(pasada).toContain('aria-invalid="true"');
    // Con error, el renglón de apoyo se va (D-54): el error lo pone la hoja en su lugar.
    expect(renderToStaticMarkup(<CampoNota texto="Hola" alCambiar={() => {}} pie={false} error />)).not.toContain('Su coach la ve');
  });
});

describe('Sus datos', () => {
  it('celular con llamar y WhatsApp, correo y cumpleaños (sin «Alumna desde»); sin salud si no llega', () => {
    const html = renderToStaticMarkup(<CuerpoDatos ficha={ficha()} alCorregir={() => {}} />);
    expect(html).toContain('998 111 5530');
    expect(html).toContain('href="tel:+529981115530"');
    expect(html).toContain('href="https://wa.me/529981115530"');
    expect(html).toContain('aria-label="Llamarle a Sofía"');
    expect(html).toContain('aria-label="Escribirle a Sofía por WhatsApp"');
    expect(html).toContain('sofia@prueba.mx');
    expect(html).toContain('3 de mayo');
    expect(html).not.toContain('Alumna desde'); // lo dice la cabecera (tarea 7), no Sus datos
    expect(html).not.toContain('Algo que cuidar');
    expect(html).toContain('Corregir sus datos');
  });

  it('la salud, solo si llega (`salud.ver_todas`)', () => {
    // El teléfono como se guarda; `renglonesDeSalud` (tarea 7) lo enseña con `displayPhone`.
    const salud = { lesion: 'Rodilla derecha', embarazo: true, emergencia: { nombre: 'Laura Herrera', telefono: '+52 998 110 2233' }, contesto: true };
    const html = renderToStaticMarkup(<CuerpoDatos ficha={ficha({ salud })} alCorregir={() => {}} />);
    expect(html).toContain('Algo que cuidar');
    expect(html).toContain('Rodilla derecha · Embarazo');
    expect(html).toContain('Si pasa algo, llamar a');
    expect(html).toContain('Laura Herrera · 998 110 2233');
  });

  it('«Nada, según lo que contestó» solo si contestó (`contesto`, tarea 1); sin contestar, «Algo que cuidar» no sale', () => {
    const nada = { lesion: null, embarazo: false, emergencia: null };
    expect(renderToStaticMarkup(<CuerpoDatos ficha={ficha({ salud: { ...nada, contesto: true } })} alCorregir={() => {}} />)).toContain('Nada, según lo que contestó');
    expect(renderToStaticMarkup(<CuerpoDatos ficha={ficha({ salud: { ...nada, contesto: false } })} alCorregir={() => {}} />)).not.toContain('Algo que cuidar');
  });

  it('sin celular ni cumpleaños, y sin permiso de corregir', () => {
    const a = { ...ficha().alumna, phone: null, birthDate: null };
    const html = renderToStaticMarkup(<CuerpoDatos ficha={ficha({ alumna: a, puede: { ...ficha().puede, datos: false } })} alCorregir={() => {}} />);
    expect(html).toContain('Sin celular');
    expect(html).not.toContain('tel:');
    // Quien no ha contestado: «Sus datos · Aún no los contesta», como el dibujo (sin «Recordárselo»: falta el aviso).
    expect(html).toContain('Sus datos</span>');
    expect(html).toContain('Aún no los contesta');
    expect(html).not.toContain('Cumpleaños');
    expect(html).not.toContain('Recordárselo');
    expect(html).not.toContain('Corregir sus datos');
  });

  it('la salud se ve siempre que exista, aunque le falten sus datos (decidido por el usuario)', () => {
    const a = { ...ficha().alumna, birthDate: null };
    const salud = { lesion: 'Rodilla derecha', embarazo: false, emergencia: null, contesto: false };
    const html = renderToStaticMarkup(<CuerpoDatos ficha={ficha({ alumna: a, salud })} alCorregir={() => {}} />);
    expect(html).toContain('Aún no los contesta');
    expect(html).toContain('Algo que cuidar');
    expect(html).toContain('Rodilla derecha');
  });
});
