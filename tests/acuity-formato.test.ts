import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ErrorAcuity } from '@/lib/acuity/errores';
import { leerDatos } from '@/lib/acuity/formato';
import { assertFueraDelRepo } from '@/lib/acuity/rutas';
import { carpetaTemporal, datosDePrueba, escribirDatos, EXPORTADO_EL, OMISION, type FilaCsv } from './helpers/acuity';

type Parcial = Parameters<typeof escribirDatos>[1];

async function leer(parcial: Parcial = {}) {
  return leerDatos(await escribirDatos(await carpetaTemporal(), parcial));
}

/** La lista de errores de `leerDatos`; falla si no lanza un `ErrorAcuity`. */
async function errores(parcial: Parcial): Promise<string[]> {
  try {
    await leer(parcial);
  } catch (e) {
    expect(e).toBeInstanceOf(ErrorAcuity);
    return (e as ErrorAcuity).lista;
  }
  throw new Error('leerDatos no lanzó');
}

const paquete = (cambios: FilaCsv) => ({ ...OMISION.paquetes[0], ...cambios });
const reserva = (cambios: FilaCsv) => ({ ...OMISION.reservas[0], ...cambios });
const decision = (caso: string, clave: string, decision = '', dato = '') => ({ caso, clave, decision, dato });

describe('leerDatos', () => {
  it('lee lo de omisión con sus tipos', async () => {
    const d = await leer();
    expect(d.clientas).toEqual([{ correo: 'ana@ejemplo.mx', nombre: 'Ana', apellido: 'Prueba', telefono: '998 123 4567', fila: 2 }]);
    expect(d.paquetes).toEqual([
      {
        codigo: 'P-1', correo: 'ana@ejemplo.mx', nombreDeQuien: 'Ana Prueba', producto: '8 clases', restantes: 5,
        venceEl: '2027-01-31', compradoEl: '2026-12-01', tipos: ['Reformer grupal'], fila: 2,
      },
    ]);
    expect(d.reservas).toEqual([
      {
        idAcuity: 'A-1', correo: 'ana@ejemplo.mx', nombre: 'Ana', apellido: 'Prueba', telefono: '998 123 4567',
        fecha: '2027-01-04', hora: '08:00', tipo: 'Reformer grupal', coach: 'Coach Uno', codigo: 'P-1', pagada: false,
        pagadoEnLineaCents: 0, reservadaEl: '2026-12-20T10:15:00-05:00', cancelada: false, fila: 2,
      },
    ]);
    expect(d.mapa).toEqual([{ producto: '8 clases', tipoLuma: '8', nombreEnLuma: '', motivo: '' }]);
    expect(d.decisiones).toEqual([{ caso: 'tipo_grupo', tipo: 'Reformer grupal' }]);
    expect(d.exportadoEl).toBe(EXPORTADO_EL);
  });

  it('datosDePrueba() es lo mismo que leerDatos da para la carpeta de omisión', async () => {
    expect(await leer()).toEqual(datosDePrueba());
    const otra = datosDePrueba({ decisiones: [] });
    expect(otra.decisiones).toEqual([]);
    expect(otra.paquetes).toEqual(datosDePrueba().paquetes);
  });

  it('pagada y cancelada en si dan true, y pagado_en_linea es entero', async () => {
    const d = await leer({ reservas: [reserva({ pagada: 'si', cancelada: 'si', pagado_en_linea: '25000', codigo: '' })] });
    expect(d.reservas[0]).toMatchObject({ pagada: true, cancelada: true, pagadoEnLineaCents: 25000, codigo: '' });
  });

  it('restantes = ilimitado da «ilimitado», y vence_el vacío da null', async () => {
    const d = await leer({ paquetes: [paquete({ restantes: 'ilimitado', vence_el: '', comprado_el: '', tipos: 'Reformer grupal|Mat' })] });
    expect(d.paquetes[0]).toMatchObject({ restantes: 'ilimitado', venceEl: null, compradoEl: null, tipos: ['Reformer grupal', 'Mat'] });
  });

  it('junta todos los errores de todos los archivos en uno solo', async () => {
    const lista = await errores({
      paquetes: [paquete({ vence_el: '2027-02-30' })],
      reservas: [reserva({ inicio: '2027-01-04' })],
    });
    expect(lista).toContain('paquetes.csv, renglón 2: «vence_el» no es un día (2027-02-30)');
    expect(lista).toContain('reservas.csv, renglón 2: «inicio» debe ser AAAA-MM-DD HH:mm (2027-01-04)');
  });

  it('una hora que no existe en inicio da error', async () => {
    const lista = await errores({ reservas: [reserva({ inicio: '2027-01-04 24:00' })] });
    expect(lista).toEqual(['reservas.csv, renglón 2: «inicio» debe ser AAAA-MM-DD HH:mm (2027-01-04 24:00)']);
  });

  it('una columna de menos o de más da error', async () => {
    const lista = await errores({
      clientas: 'correo,nombre,apellido\nana@ejemplo.mx,Ana,Prueba\n',
      mapa: 'producto,tipo_luma,nombre_en_luma,edad\n8 clases,8,,30\n',
    });
    expect(lista).toContain('clientas.csv: faltan las columnas telefono');
    expect(lista).toContain('mapa-paquetes.csv: sobran las columnas edad');
  });

  it('un archivo que falta da error', async () => {
    expect(await errores({ decisiones: null })).toEqual(['falta el archivo decisiones.csv']);
  });

  it('un CSV con columnas de más en un renglón dice el archivo', async () => {
    const lista = await errores({ clientas: 'correo,nombre,apellido,telefono\nana@ejemplo.mx,Ana,Prueba,1,2\n' });
    expect(lista).toEqual(['clientas.csv, renglón 2: trae 5 columnas y el encabezado 4']);
  });

  it('un código o un id_acuity repetidos dan error', async () => {
    const lista = await errores({
      paquetes: [paquete({}), paquete({})],
      reservas: [reserva({}), reserva({}), reserva({})],
    });
    expect(lista).toContain('paquetes.csv: el código P-1 está en los renglones 2 y 3');
    expect(lista).toContain('reservas.csv: el id_acuity A-1 está en los renglones 2, 3 y 4');
  });

  it('pagada que no es si ni no da error', async () => {
    const lista = await errores({ reservas: [reserva({ pagada: 'tal vez' })] });
    expect(lista).toEqual(['reservas.csv, renglón 2: «pagada» debe ser si o no (tal vez)']);
  });

  it('cancelada que no es si ni no da error', async () => {
    const lista = await errores({ reservas: [reserva({ cancelada: 'quizá' })] });
    expect(lista).toEqual(['reservas.csv, renglón 2: «cancelada» debe ser si o no (quizá)']);
  });

  it('restantes que no es número ni ilimitado, y centavos que no son enteros, dan error', async () => {
    const lista = await errores({ paquetes: [paquete({ restantes: '-1' })], reservas: [reserva({ pagado_en_linea: '250.00' })] });
    expect(lista).toContain('paquetes.csv, renglón 2: «restantes» debe ser un número o ilimitado (-1)');
    expect(lista).toContain('reservas.csv, renglón 2: «pagado_en_linea» debe ser un número entero de centavos (250.00)');
  });

  it('un código con «:» da error en paquetes y en reservas: chocaría con las claves del importador (suelta:<id>)', async () => {
    const lista = await errores({
      paquetes: [paquete({ codigo: 'suelta:A-5' })],
      reservas: [reserva({ codigo: 'suelta:A-5' })],
    });
    const porque = 'el importador usa «:» en sus claves (como suelta:<id> para la clase suelta); cámbialo igual en paquetes.csv, reservas.csv y decisiones.csv';
    expect(lista).toContain(`paquetes.csv, renglón 2: «codigo» lleva «:» (suelta:A-5): ${porque}`);
    expect(lista).toContain(`reservas.csv, renglón 2: «codigo» lleva «:» (suelta:A-5): ${porque}`);
    // Sin «:», cualquier otro carácter pasa.
    const d = await leer({ paquetes: [paquete({ codigo: 'P-1/ab' })], reservas: [reserva({ codigo: 'P-1/ab' })] });
    expect(d.reservas[0].codigo).toBe('P-1/ab');
  });

  it('reservada_el que no es fecha y hora ISO da error', async () => {
    const lista = await errores({ reservas: [reserva({ reservada_el: '2026-12-20 10:15' })] });
    expect(lista).toEqual([
      'reservas.csv, renglón 2: «reservada_el» debe ser fecha y hora ISO, como 2026-12-29T22:00:00-05:00 (2026-12-20 10:15)',
    ]);
  });

  it('un tipo_luma vacío da error; no se valida contra la base', async () => {
    const lista = await errores({ mapa: [{ producto: '8 clases', tipo_luma: '', nombre_en_luma: '' }] });
    expect(lista).toEqual(['mapa-paquetes.csv, renglón 2: «tipo_luma» va vacío: escribe la key de su tipo en LÜMA o no_se_trae']);
    const d = await leer({ mapa: [{ producto: '8 clases', tipo_luma: '20', nombre_en_luma: '' }] });
    expect(d.mapa[0].tipoLuma).toBe('20');
  });

  it('no_se_trae lleva su motivo en nombre_en_luma', async () => {
    const d = await leer({
      mapa: [OMISION.mapa[0], { producto: 'Regalo $500', tipo_luma: 'no_se_trae', nombre_en_luma: 'regalo por monto' }],
    });
    expect(d.mapa[1]).toEqual({ producto: 'Regalo $500', tipoLuma: 'no_se_trae', nombreEnLuma: '', motivo: 'regalo por monto' });
  });

  it('no_se_trae se reconoce con mayúsculas', async () => {
    const d = await leer({ mapa: [OMISION.mapa[0], { producto: 'Regalo $500', tipo_luma: 'No_Se_Trae', nombre_en_luma: 'regalo por monto' }] });
    expect(d.mapa[1]).toEqual({ producto: 'Regalo $500', tipoLuma: 'no_se_trae', nombreEnLuma: '', motivo: 'regalo por monto' });
  });

  it('un renglón mal contado a media hoja lleva el número del archivo, y se juntan todos', async () => {
    const lista = await errores({ clientas: 'correo,nombre,apellido,telefono\nana@ejemplo.mx,Ana,Prueba,1,2\n\nbea@ejemplo.mx,Bea\n' });
    expect(lista).toEqual([
      'clientas.csv, renglón 2: trae 5 columnas y el encabezado 4',
      'clientas.csv, renglón 4: trae 2 columnas y el encabezado 4',
    ]);
  });

  it('el renglón de un error de valor lleva el número del archivo aunque haya vacíos antes', async () => {
    const lista = await errores({ reservas: `${['id_acuity', 'correo', 'nombre', 'apellido', 'telefono', 'inicio', 'tipo', 'coach', 'codigo', 'pagada', 'pagado_en_linea', 'reservada_el', 'cancelada', 'exportado_el'].join(',')}\n\nA-1,ana@ejemplo.mx,Ana,Prueba,1,2027-01-04 08:00,Reformer grupal,Coach Uno,P-1,tal vez,0,2026-12-20T10:15:00-05:00,no,${EXPORTADO_EL}\n` });
    expect(lista).toEqual(['reservas.csv, renglón 3: «pagada» debe ser si o no (tal vez)']);
  });

  it('un producto dos veces en el mapa da error', async () => {
    const lista = await errores({ mapa: [OMISION.mapa[0], OMISION.mapa[0]] });
    expect(lista).toEqual(['mapa-paquetes.csv: el producto 8 clases está en los renglones 2 y 3']);
  });

  it('salta los renglones vacíos que deja Excel', async () => {
    const d = await leer({ decisiones: 'caso,clave,decision,dato\n,,,\n' });
    expect(d.decisiones).toEqual([]);
  });

  it.each(['ana lopez@ejemplo.mx', 'ana@ejemplo', 'ana.ejemplo.mx', 'ana@ejemplo.mx; ana2@ejemplo.mx'])('un correo mal escrito es un error en los tres archivos: %s', async (correo) => {
    expect(await errores({ clientas: [{ ...OMISION.clientas[0], correo }], paquetes: [paquete({ correo })], reservas: [reserva({ correo })] })).toEqual([
      `clientas.csv, renglón 2: «correo» no es un correo (${correo})`,
      `paquetes.csv, renglón 2: «correo» no es un correo (${correo})`,
      `reservas.csv, renglón 2: «correo» no es un correo (${correo})`,
    ]);
  });

  it('un correo vacío o con mayúsculas pasa', async () => {
    const d = await leer({ clientas: [{ ...OMISION.clientas[0], correo: 'Ana@Ejemplo.MX' }], paquetes: [paquete({ correo: '' })], reservas: [reserva({ correo: '' })] });
    expect([d.clientas[0].correo, d.paquetes[0].correo, d.reservas[0].correo]).toEqual(['Ana@Ejemplo.MX', '', '']);
  });

  describe('la hora del export (R1)', () => {
    it('distinta entre paquetes.csv y reservas.csv da error', async () => {
      const lista = await errores({ reservas: [reserva({ exportado_el: '2026-12-29T23:30:00-05:00' })] });
      expect(lista).toEqual([
        'paquetes.csv y reservas.csv no salieron del mismo export: «exportado_el» trae horas distintas (2026-12-29T22:00:00-05:00, 2026-12-29T23:30:00-05:00)',
      ]);
    });
    it('la misma hora escrita con otra zona cuenta como la misma', async () => {
      const d = await leer({ reservas: [reserva({ exportado_el: '2026-12-30T03:00:00Z' })] });
      expect(d.exportadoEl).toBe(EXPORTADO_EL);
    });
    it('vacía da error', async () => {
      const lista = await errores({ paquetes: [paquete({ exportado_el: '' })] });
      expect(lista).toEqual(['paquetes.csv, renglón 2: «exportado_el» debe ser fecha y hora ISO, como 2026-12-29T22:00:00-05:00 ()']);
    });
    it('sin paquetes ni reservas es null', async () => {
      const d = await leer({ paquetes: [], reservas: [] });
      expect(d.exportadoEl).toBeNull();
    });
  });

  describe('decisiones.csv', () => {
    it('caso=hora da día de la semana y horas; un día que no existe da error', async () => {
      const d = await leer({ decisiones: [decision('hora', 'lunes 07:00', '', '08:00'), decision('hora', 'Miércoles 19:00', '', '18:00')] });
      expect(d.decisiones).toEqual([
        { caso: 'hora', weekday: 0, de: '07:00', a: '08:00' },
        { caso: 'hora', weekday: 2, de: '19:00', a: '18:00' },
      ]);
      const lista = await errores({ decisiones: [decision('hora', 'lunis 07:00', '', '08:00'), decision('hora', 'martes 07:00', '', '8:00')] });
      expect(lista).toEqual([
        'decisiones.csv, renglón 2: caso=hora: la clave debe ser un día de la semana y una hora HH:mm, como «lunes 07:00» (lunis 07:00)',
        'decisiones.csv, renglón 3: caso=hora: el dato debe ser una hora HH:mm (8:00)',
      ]);
    });

    it('caso=par ordena la clave y pide el correo que se queda al juntar', async () => {
      const d = await leer({
        decisiones: [
          decision('par', 'bea@ejemplo.mx|ana@ejemplo.mx', 'juntar', 'ana@ejemplo.mx'),
          decision('par', 'eva@ejemplo.mx|dora@ejemplo.mx', 'separadas'),
        ],
      });
      expect(d.decisiones).toEqual([
        { caso: 'par', clave: 'ana@ejemplo.mx|bea@ejemplo.mx', decision: 'juntar', queda: 'ana@ejemplo.mx' },
        { caso: 'par', clave: 'dora@ejemplo.mx|eva@ejemplo.mx', decision: 'separadas', queda: null },
      ]);
      const lista = await errores({ decisiones: [decision('par', 'ana@ejemplo.mx|bea@ejemplo.mx', 'juntar', 'eva@ejemplo.mx')] });
      expect(lista).toEqual(['decisiones.csv, renglón 2: caso=par: con juntar, el dato es uno de los dos correos (eva@ejemplo.mx)']);
    });

    it('caso=correo va por código o por id_acuity (R10)', async () => {
      const d = await leer({ decisiones: [decision('correo', 'P-1', '', ' Ana.Nueva@Ejemplo.mx '), decision('correo', 'A-1', '', 'bea@ejemplo.mx')] });
      expect(d.decisiones).toEqual([
        { caso: 'correo', clave: 'P-1', correo: 'ana.nueva@ejemplo.mx' },
        { caso: 'correo', clave: 'A-1', correo: 'bea@ejemplo.mx' },
      ]);
      const lista = await errores({ decisiones: [decision('correo', 'Ana Prueba|998 123 4567', '', 'ana@ejemplo.mx'), decision('correo', 'P-1', '', 'sin-arroba')] });
      expect(lista).toEqual([
        'decisiones.csv, renglón 2: caso=correo: la clave debe ser un código de paquetes.csv o un id_acuity de reservas.csv (Ana Prueba|998 123 4567)',
        'decisiones.csv, renglón 3: caso=correo: el dato no es un correo (sin-arroba)',
      ]);
    });

    it('caso=correo con una clave que es código y también id_acuity da error', async () => {
      const lista = await errores({
        reservas: [reserva({}), reserva({ id_acuity: 'P-1' })],
        decisiones: [decision('correo', 'P-1', '', 'ana@ejemplo.mx')],
      });
      expect(lista).toEqual([
        'decisiones.csv, renglón 2: caso=correo: la clave P-1 es a la vez un código de paquetes.csv y un id_acuity de reservas.csv: no se sabe a cuál va',
      ]);
    });

    it('caso=codigo admite de_quien_reserva con o sin correo y de_quien_compro (R2)', async () => {
      const d = await leer({
        paquetes: [paquete({}), paquete({ codigo: 'P-2' })],
        decisiones: [decision('codigo', 'P-1', 'de_quien_reserva', 'Bea@ejemplo.mx'), decision('codigo', 'P-2', 'de_quien_compro')],
      });
      expect(d.decisiones).toEqual([
        { caso: 'codigo', clave: 'P-1', decision: 'de_quien_reserva', correo: 'bea@ejemplo.mx' },
        { caso: 'codigo', clave: 'P-2', decision: 'de_quien_compro', correo: null },
      ]);
      const lista = await errores({
        decisiones: [
          decision('codigo', 'P-9', 'de_quien_reserva'),
          decision('codigo', 'P-1', 'regalado'),
          decision('codigo', 'A-1', 'de_quien_compro', 'bea@ejemplo.mx'),
        ],
      });
      expect(lista).toEqual([
        'decisiones.csv, renglón 2: caso=codigo: la clave no es un código de paquetes.csv ni de reservas.csv (P-9)',
        'decisiones.csv, renglón 3: caso=codigo: la decisión debe ser de_quien_reserva o de_quien_compro (regalado)',
        'decisiones.csv, renglón 4: caso=codigo: la clave no es un código de paquetes.csv ni de reservas.csv (A-1)',
        'decisiones.csv, renglón 4: caso=codigo: con de_quien_compro el dato va vacío (bea@ejemplo.mx)',
      ]);
    });

    it('caso=codigo acepta un código que solo está en reservas.csv', async () => {
      const d = await leer({
        reservas: [reserva({ codigo: 'P-7' })],
        decisiones: [decision('codigo', 'P-7', 'de_quien_compro')],
      });
      expect(d.decisiones).toEqual([{ caso: 'codigo', clave: 'P-7', decision: 'de_quien_compro', correo: null }]);
    });

    it('caso=tipo_grupo da el tipo de Acuity (R7)', async () => {
      const d = await leer({
        reservas: [reserva({}), reserva({ id_acuity: 'A-2', tipo: 'Mat' })],
        decisiones: [decision('tipo_grupo', 'Reformer grupal'), decision('tipo_grupo', 'Mat')],
      });
      expect(d.decisiones).toEqual([
        { caso: 'tipo_grupo', tipo: 'Reformer grupal' },
        { caso: 'tipo_grupo', tipo: 'Mat' },
      ]);
      expect(await errores({ decisiones: [decision('tipo_grupo', '')] })).toEqual([
        'decisiones.csv, renglón 2: caso=tipo_grupo: la clave es el tipo de cita de Acuity y va vacía',
      ]);
    });

    it('caso=tipo_grupo con un tipo que no está en reservas.csv da error', async () => {
      expect(await errores({ decisiones: [decision('tipo_grupo', 'Reformer Grupal')] })).toEqual([
        'decisiones.csv, renglón 2: caso=tipo_grupo: la clave no es un tipo de las citas ni de los paquetes (Reformer Grupal); los tipos son: Reformer grupal',
      ]);
    });

    it('caso=tipo_grupo vale con un tipo que solo está en los tipos de un paquete', async () => {
      const d = await leer({
        paquetes: [paquete({ tipos: 'Reformer grupal|Barre' })],
        decisiones: [decision('tipo_grupo', 'Barre')],
      });
      expect(d.decisiones).toEqual([{ caso: 'tipo_grupo', tipo: 'Barre' }]);
    });

    it('caso=cuenta_existente solo admite no_traer (R12)', async () => {
      const d = await leer({ decisiones: [decision('cuenta_existente', 'Cora@Ejemplo.mx', 'no_traer')] });
      expect(d.decisiones).toEqual([{ caso: 'cuenta_existente', correo: 'cora@ejemplo.mx', decision: 'no_traer' }]);
      expect(await errores({ decisiones: [decision('cuenta_existente', 'cora@ejemplo.mx', 'usar')] })).toEqual([
        'decisiones.csv, renglón 2: caso=cuenta_existente: solo se puede no_traer; para traerla, reactívala antes en el panel (usar)',
      ]);
    });

    it('un caso que no existe o una decisión repetida dan error', async () => {
      const lista = await errores({
        decisiones: [decision('otro', 'x'), decision('tipo_grupo', 'Reformer grupal'), decision('tipo_grupo', 'Reformer grupal')],
      });
      expect(lista).toEqual([
        'decisiones.csv, renglón 2: el caso debe ser correo, par, hora, cuenta_existente, codigo o tipo_grupo (otro)',
        'decisiones.csv: la decisión tipo_grupo Reformer grupal está en los renglones 3 y 4',
      ]);
    });
  });
});

describe('assertFueraDelRepo', () => {
  it('rechaza una ruta dentro del repo', () => {
    const dentro = path.resolve(__dirname, '..', 'respaldo-acuity');
    expect(() => assertFueraDelRepo(dentro)).toThrow(ErrorAcuity);
    expect(() => assertFueraDelRepo(dentro)).toThrow('Los datos de las alumnas no van dentro del repo: usa luma\\respaldos\\acuity\\<fecha>.');
  });
  it('acepta una ruta en el temporal del sistema', () => {
    const fuera = path.join(os.tmpdir(), 'acuity-2026-12-29');
    expect(assertFueraDelRepo(fuera)).toBe(path.resolve(fuera));
  });
});
