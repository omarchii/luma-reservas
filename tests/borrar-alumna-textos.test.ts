import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { esNotaDeLaApp, limpiaBitacora, limpiaCambioDeOtra, limpiaSuyo, limpiaTexto, quienEra, sinDatosEnAviso } from '@/lib/apertura/borrar-textos';
import { NOTA_DEVUELTO_FUERA } from '@/lib/dinero/devuelto-fuera';
import { avisoDeConekta } from '@/lib/pagos/conekta-traduce';

/* Quitar el nombre, el correo y el celular de los textos: la parte que no toca la base. */

const Q = quienEra({ name: 'Ana María', lastName: 'López García', email: 'ana.lopez@ejemplo.mx', phone: '+52 998 111 5530' });

describe('limpiaTexto', () => {
  it.each([
    ['Le cobré a Ana María López García en la puerta', 'Le cobré a Alumna borrada en la puerta'],
    ['Pidió la señora López que se anule', 'Pidió la señora Alumna borrada que se anule'],
    ['ANA LOPEZ pidió su dinero', 'Alumna borrada pidió su dinero'],
    ['Escribir a Ana.Lopez@ejemplo.mx o al 9981115530', 'Escribir a [borrado] o al [borrado]'],
    ['Tel. +52 (998) 111-55-30.', 'Tel. [borrado].'],
  ])('%s', (antes, despues) => expect(limpiaTexto(antes, Q)).toBe(despues));

  it.each(['Mariana y Analía llegaron tarde', 'mariana.lopez@ejemplo.mx', 'folio 199811155301', 'la ana de siempre', ''])('no toca «%s»', (t) => expect(limpiaTexto(t, Q)).toBe(t));

  it('sin celular ni apellido no borra de más', () => {
    const s = quienEra({ name: 'Sol', lastName: '', email: 'sol@ejemplo.mx', phone: null });
    expect(limpiaTexto('Hace sol y Sol llegó a la 1', s)).toBe('Hace sol y Alumna borrada llegó a la 1');
  });

  it('respeta el tope de letras de la columna', () => {
    const s = quienEra({ name: 'Ana', lastName: '', email: 'a@ejemplo.mx', phone: null });
    expect([...limpiaTexto(`Ana ${'x'.repeat(136)}`, s, 140)]).toHaveLength(140);
  });
});

describe('un nombre guardado en minúsculas', () => {
  const s = quienEra({ name: 'maría', lastName: 'del mar de la paz', email: 'm@ejemplo.mx', phone: null });
  it.each([
    ['Reservó a Alumna borrada en la clase del mar 22 dic · 8:00 AM', 'Reservó a Alumna borrada en la clase del mar 22 dic · 8:00 AM'],
    ['Pagó en paz', 'Pagó en paz'],
    ['Pagó maría del mar de la paz en la puerta', 'Pagó Alumna borrada en la puerta'],
    ['Pagó maria del mar de la paz', 'Pagó Alumna borrada'],
    ['Pagó María del Mar', 'Pagó Alumna borrada'],
    ['PAZ pidió su dinero', 'Alumna borrada pidió su dinero'],
  ])('en lo que puede ser de otra persona, sus palabras sueltas no borran las de todos: %s', (antes, despues) => expect(limpiaTexto(antes, s)).toBe(despues));
  it('con una sola palabra en minúsculas tampoco', () => {
    expect(limpiaTexto('Hace sol y Sol llegó', quienEra({ name: 'sol', lastName: '', email: 'sol@ejemplo.mx', phone: null }))).toBe('Hace sol y Alumna borrada llegó');
  });
});

describe('limpiaSuyo: en un texto que es solo suyo, sin mirar mayúsculas ni acentos', () => {
  const de = (name: string, lastName: string) => quienEra({ name, lastName, email: 'x@ejemplo.mx', phone: '9981115530' });
  it.each([
    ['ya le avisé a xiomara que no salió', de('Xiomara', 'Zarzuela'), 'ya le avisé a Alumna borrada que no salió'],
    ['Sofía pasó por su efectivo', de('Sofia', 'Zarzuela'), 'Alumna borrada pasó por su efectivo'],
    ['Sofi\u0301a pasó', de('Sofia', 'Zarzuela'), 'Alumna borrada pasó'],
    ['habló sofia   zarzuela, por fin', de('Sofía', 'Zarzuela'), 'habló Alumna borrada, por fin'],
    ['La Sra. De la O pidió su devolución', de('Marisol', 'De la O'), 'La Sra. Alumna borrada pidió su devolución'],
    ['marisol de la o, por teléfono', de('Marisol', 'De la O'), 'Alumna borrada, por teléfono'],
    ['nunez al 998 111 5530', de('Ana', 'Núñez'), 'Alumna borrada al [borrado]'],
    ['ÁNGELA y su prima', de('Angela', 'Ruiz'), 'Alumna borrada y su prima'],
  ])('%s', (antes, q, despues) => expect(limpiaSuyo(antes, q)).toBe(despues));

  it.each(['anabel y mariana', 'de la otra semana', 'folio L-0042 · $2,100', ''])('no toca «%s»', (t) => expect(limpiaSuyo(t, de('Ana', 'De la O'))).toBe(t));

  it.each([
    ['pagó el 3 de abril', de('Abril', 'Ruiz'), 'pagó el 3 de abril'],
    ['Abril pagó el 3 de abril', de('Abril', 'Ruiz'), 'Alumna borrada pagó el 3 de abril'],
    ['abril ruiz pagó', de('Abril', 'Ruiz'), 'Alumna borrada pagó'],
    ['recogió su dinero', de('Ana', 'Su'), 'recogió su dinero'],
    ['la Sra. Su recogió', de('Ana', 'Su'), 'la Sra. Alumna borrada recogió'],
  ])('en minúsculas y solo, un mes o una palabra de dos letras se queda: %s', (antes, q, despues) => expect(limpiaSuyo(antes, q)).toBe(despues));

  it('respeta el tope de la columna', () => expect([...limpiaSuyo(`ana ${'x'.repeat(136)}`, de('Ana', 'Ruiz'), 140)]).toHaveLength(140));
});

describe('limpiaBitacora: el nombre se quita aunque sea el de antes', () => {
  const VIEJO = 'Anita del Carmen Pérez';
  it.each([
    ['alumna.alta', `Dio de alta a ${VIEJO}`, 'Dio de alta a Alumna borrada'],
    ['alumna.datos', `Corrigió los datos de ${VIEJO}: el nombre y el celular`, 'Corrigió los datos de Alumna borrada: el nombre y el celular'],
    ['alumna.nota', `Borró la nota de ${VIEJO}`, 'Borró la nota de Alumna borrada'],
    ['alumna.devolver', `Le regresó a ${VIEJO} una clase y 7 días · Se enfermó`, 'Le regresó a Alumna borrada una clase y 7 días · Otro'],
    ['alumna.ajustar', `Ajustó el paquete de ${VIEJO}: 2 clases más · Salud o viaje`, 'Ajustó el paquete de Alumna borrada: 2 clases más · Otro'],
    ['alumna.deshacer', `Deshizo la clase que le regresó a ${VIEJO}`, 'Deshizo la clase que le regresó a Alumna borrada'],
    ['alumna.vender', `Le vendió 12 clases a ${VIEJO} · $2,100 en efectivo`, 'Le vendió 12 clases a Alumna borrada · $2,100 en efectivo'],
    ['alumna.vender', `Le dio una clase muestra de cortesía a ${VIEJO}`, 'Le dio una clase muestra de cortesía a Alumna borrada'],
    ['reserva.reservar', `Recibió sin reserva a ${VIEJO} en la clase del mié 25 nov · 8:00 AM`, 'Recibió sin reserva a Alumna borrada en la clase del mié 25 nov · 8:00 AM'],
    ['reserva.cambiar', `Cambió la reserva de ${VIEJO} del mié 25 nov · 8:00 AM a la del jue 26 nov · 9:00 AM`, 'Cambió la reserva de Alumna borrada del mié 25 nov · 8:00 AM a la del jue 26 nov · 9:00 AM'],
    ['reserva.cancelar', `Canceló a tiempo la reserva de ${VIEJO} del mié 25 nov · 8:00 AM`, 'Canceló a tiempo la reserva de Alumna borrada del mié 25 nov · 8:00 AM'],
    ['venta.pago_de_mas', `Llegó un pago de más de $2,100 de ${VIEJO}`, 'Llegó un pago de más de $2,100 de Alumna borrada'],
    ['venta.pago_en_linea', `${VIEJO} pagó 12 clases en línea · $2,100`, 'Alumna borrada pagó 12 clases en línea · $2,100'],
    ['venta.reembolso_hecho', `La pasarela devolvió $2,100 a ${VIEJO} (D-3)`, 'La pasarela devolvió $2,100 a Alumna borrada (D-3)'],
    ['venta.reembolso_fallido', `La pasarela no pudo devolver $2,100 a ${VIEJO}`, 'La pasarela no pudo devolver $2,100 a Alumna borrada'],
    ['venta.reembolso_fallido', `La devolución de $2,100 a ${VIEJO} (D-3) se revirtió: el dinero volvió al estudio`, 'La devolución de $2,100 a Alumna borrada (D-3) se revirtió: el dinero volvió al estudio'],
    ['venta.reembolso_sin_respuesta', `La pasarela no responde por la devolución de $2,100 a ${VIEJO}: queda por revisar`, 'La pasarela no responde por la devolución de $2,100 a Alumna borrada: queda por revisar'],
    ['por_revisar.revisado', `Revisó un pago de más de $2,100 de ${VIEJO}: hablé con Ana`, 'Revisó un pago de más de $2,100 de Alumna borrada: [borrado]'],
    ['por_revisar.revisado', `Revisó un paquete sin entregar de ${VIEJO}: listo`, 'Revisó un paquete sin entregar de Alumna borrada: [borrado]'],
    ['por_revisar.revisado', `Revisó una devolución de $2,100 a ${VIEJO} que no salió: listo`, 'Revisó una devolución de $2,100 a Alumna borrada que no salió: [borrado]'],
    ['venta.devuelto_fuera', `Anotó una devolución de $2,100 a ${VIEJO}, hecha desde Conekta (D-3)`, 'Anotó una devolución de $2,100 a Alumna borrada, hecha desde Conekta (D-3)'],
    ['reserva.lista', `Anotó a ${VIEJO} en la lista de la clase del mié 25 nov · 8:00 AM`, 'Anotó a Alumna borrada en la lista de la clase del mié 25 nov · 8:00 AM'],
    ['caja.anular', `Anuló L-0044 de ${VIEJO}`, 'Anuló L-0044 de Alumna borrada'],
    ['caja.anular', `Anuló la cortesía de ${VIEJO}`, 'Anuló la cortesía de Alumna borrada'],
    ['caja.reembolsar', `Le devolvió su dinero a ${VIEJO} (D-0003, D-0004) · $2,100: $1,000 en efectivo y $1,100 con tarjeta`, 'Le devolvió su dinero a Alumna borrada (D-0003, D-0004) · $2,100: $1,000 en efectivo y $1,100 con tarjeta'],
    ['caja.corregir', 'Corrigió cómo se pagó L-0044, ahora L-0045 · $2,100 con tarjeta', 'Corrigió cómo se pagó L-0044, ahora L-0045 · $2,100 con tarjeta'],
    ['caja.cambiar', `Le cambió el paquete a ${VIEJO}: ahora 12 clases (L-0044, ahora L-0045) · $550 en efectivo`, 'Le cambió el paquete a Alumna borrada: ahora 12 clases (L-0044, ahora L-0045) · $550 en efectivo'],
    // Lo de la otra se queda, aunque comparta con ella un nombre o un apellido.
    ['caja.cambiar', `Pasó la compra de ${VIEJO} a Bea López (L-0044, ahora L-0045) · $550 en efectivo`, 'Pasó la compra de Alumna borrada a Bea López (L-0044, ahora L-0045) · $550 en efectivo'],
    ['caja.cambiar', `Le dio a ${VIEJO} la compra de Bea López: 12 clases (L-0044, ahora L-0045)`, 'Le dio a Alumna borrada la compra de Bea López: 12 clases (L-0044, ahora L-0045)'],
    ['aviso.enterada', `Le avisó a ${VIEJO} de la clase cancelada de las 8:00 AM`, 'Le avisó a Alumna borrada de la clase cancelada de las 8:00 AM'],
  ])('%s · %s', (accion, antes, despues) => expect(limpiaBitacora(accion, antes, Q)).toBe(despues));

  it('una frase que ya no conoce no deja el nombre: queda la frase general', () => {
    expect(limpiaBitacora('alumna.alta', 'Agregó a la alumna Anita Pérez', Q)).toBe('Alumna borrada');
  });
  it('conoce todas las acciones de Caja que se anotan en una alumna (si falla: suma la nueva a FRASES, borrar-textos.ts)', () => {
    const caja = join(process.cwd(), 'src/lib/caja');
    const acciones = readdirSync(caja).flatMap((f) => [...readFileSync(join(caja, f), 'utf8').matchAll(/action: '(caja\.\w+)'/g)].map((m) => m[1]));
    expect([...new Set(acciones)].sort()).toEqual(['caja.anular', 'caja.cambiar', 'caja.corregir', 'caja.reembolsar']);
    for (const a of acciones) expect(limpiaBitacora(a, 'Una frase nueva de Anita Pérez', Q), a).toBe('Alumna borrada');
  });
  it.each([
    [`Pasó la compra de Bea López a ${VIEJO} (L-0044, ahora L-0045) · $550 en efectivo`, 'Pasó la compra de Bea López a Alumna borrada (L-0044, ahora L-0045) · $550 en efectivo'],
    [`Pasó la compra de Bea López a ${VIEJO}`, 'Pasó la compra de Bea López a Alumna borrada'],
    [`Le dio a Bea López la compra de ${VIEJO}: 12 clases (L-0044, ahora L-0045)`, 'Le dio a Bea López la compra de Alumna borrada: 12 clases (L-0044, ahora L-0045)'],
  ])('en la bitácora de la otra, la compra que pasó entre las dos: %s', (antes, despues) => {
    expect(limpiaCambioDeOtra(antes)).toBe(despues);
    expect(limpiaCambioDeOtra(despues)).toBe(despues);
  });
  it.each([
    ['Revisó una devolución de $600 a Xiomara Zarzuela sin respuesta: está enferma: y su mamá\ntambién', 'Revisó una devolución de $600 a Alumna borrada sin respuesta: [borrado]'],
    ['Revisó el aviso de la pasarela: está embarazada', 'Revisó el aviso de la pasarela: [borrado]'],
    ['Revisó un pago de más de $600: era de su prima', 'Revisó un pago de más de $600: [borrado]'],
    ['Revisó una devolución de $600 que no salió: está enferma', 'Revisó una devolución de $600 que no salió: [borrado]'],
    // La que cerró la app sola: su nota no la escribió nadie.
    [`Revisó un pago de más de $600 de Xiomara: ${NOTA_DEVUELTO_FUERA}`, `Revisó un pago de más de $600 de Alumna borrada: ${NOTA_DEVUELTO_FUERA}`],
    ['Una frase que ya no conoce de Xiomara: está enferma', '[borrado]'],
  ])('de «Ya lo revisé» se va la nota entera: %s', (antes, despues) => {
    expect(limpiaBitacora('por_revisar.revisado', antes, Q)).toBe(despues);
    expect(limpiaBitacora('por_revisar.revisado', despues, Q)).toBe(despues);
  });
  it('las notas que escribe la app son las mismas que reconoce el borrado', () => {
    const fuera = readFileSync(join(process.cwd(), 'src/lib/dinero/devuelto-fuera.ts'), 'utf8').match(/const NOTA_REEMBOLSO = '([^']+)'/)?.[1];
    expect([NOTA_DEVUELTO_FUERA, fuera ?? '', 'Se devolvió desde Conekta y está enferma'].map(esNotaDeLaApp)).toEqual([true, true, false]);
  });
  it('una acción sin nombre se queda igual', () => {
    const t = 'Canceló a tiempo una reserva del mié 25 nov · 8:00 AM (ya no era tarde: la clase regresó sola)';
    expect(limpiaBitacora('reserva.cancelar_regresar', t, Q)).toBe(t);
  });
});

describe('sinDatosEnAviso', () => {
  const raw = {
    id: 'evt_1', type: 'order.paid', created_at: 1797800000,
    data: {
      object: {
        id: 'ord_2tQ8dkAeMdwLQAq7Q', object: 'order', amount: 210000, currency: 'MXN', payment_status: 'paid',
        customer_info: { object: 'customer_info', customer_id: 'cus_1', name: 'Anita Pérez', email: 'vieja@ejemplo.mx', phone: '+529980000000' },
        shipping_contact: { receiver: 'Anita', address: { street1: 'Calle 1', postal_code: '77500' } },
        metadata: { pago_id: 'b1f3a6de-0000-4000-8000-000000000001' },
        charges: { has_more: false, data: [{ id: 'chg_1', status: 'paid', paid_at: 1797800000, amount: 210000, description: 'Pago de ana.lopez@ejemplo.mx', payment_method: { brand: 'visa', last4: '4242' } }] },
      },
    },
  };
  it('quita quién es y conserva todo lo del cobro', () => {
    const limpio = sinDatosEnAviso(raw, Q);
    const texto = JSON.stringify(limpio);
    for (const dato of ['Anita', 'vieja@', '9980000000', 'ana.lopez', 'Calle 1', '77500']) expect(texto).not.toContain(dato);
    expect(texto).toContain('cus_1');
    expect(avisoDeConekta(limpio)).toEqual(avisoDeConekta(raw));
    expect(sinDatosEnAviso(limpio, Q)).toEqual(limpio);
  });
  it('un aviso de un `customer`: también los que tenía antes, aunque hoy sean otros', () => {
    const de = { id: 'evt_2', type: 'customer.updated', data: { object: { id: 'cus_1', object: 'customer', name: 'Anita Pérez', email: 'vieja@ejemplo.mx', phone: '+529980000000', created_at: 1 }, previous_attributes: { name: 'Anita P.', phone: '9980000001' } } };
    expect(sinDatosEnAviso(de, Q)).toEqual({
      id: 'evt_2', type: 'customer.updated',
      data: { object: { id: 'cus_1', object: 'customer', name: '[borrado]', email: '[borrado]', phone: '[borrado]', created_at: 1 }, previous_attributes: { name: '[borrado]', phone: '[borrado]' } },
    });
  });
});
