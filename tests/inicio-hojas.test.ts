import { describe, expect, it } from 'vitest';
import { NO_SE_GUARDO_SIN_RED, cabeEnElRenglon, clasesQueRegresan, conLoQueCabe, cuandoLaPidio, diasDePausa, listoAceptada, listoNoSePudo, loQuePaso, motivoDePausa, notaLarga, notaNoCabe, pidioDesde, quePaquete, venceHoy } from '@/app/panel/inicio/hojas-textos';

const AHORA = new Date('2026-12-09T13:52:00Z'); // 8:52 del miércoles 9 en Cancún
/** Los espacios que no se parten, como espacios: aquí importa la frase. */
const plano = (t: string) => t.replaceAll('\u00a0', ' ');

describe('contestar una pausa: lo que dice la hoja (bloque 1, p15 y p16)', () => {
  it('qué paquete: por su número de clases o por su nombre', () => {
    expect(plano(quePaquete('16 clases'))).toBe('Quiere congelar su paquete de 16 clases.');
    expect(quePaquete('Ilimitado')).toBe('Quiere congelar su paquete Ilimitado.');
    expect(quePaquete('Paquete navideño')).toBe('Quiere congelar su paquete navideño.');
  });
  it('lo que escribió, entre comillas; si solo eligió el motivo, el motivo', () => {
    expect(motivoDePausa({ reason: 'otro', reasonNote: ' Salgo de viaje. ' })).toEqual({ texto: '«Salgo de viaje.»', escrito: true });
    expect(motivoDePausa({ reason: 'viaje', reasonNote: null })).toEqual({ texto: 'Por viaje', escrito: false });
    expect(motivoDePausa({ reason: 'enfermedad', reasonNote: null }).texto).toBe('Por enfermedad');
    expect(motivoDePausa({ reason: 'otro', reasonNote: null }).texto).toBe('Por otro motivo');
  });
  it('cuándo la pidió, con el día del estudio', () => {
    expect(plano(cuandoLaPidio(new Date('2026-12-09T02:40:00Z'), AHORA, true))).toBe('Lo escribió ella ayer a las 9:40 PM');
    expect(plano(cuandoLaPidio(new Date('2026-12-09T06:10:00Z'), AHORA, false))).toBe('La pidió hoy a la 1:10 AM');
    expect(plano(cuandoLaPidio(new Date('2026-12-06T18:00:00Z'), AHORA, false))).toBe('La pidió el 6 de diciembre a la 1:00 PM');
  });
  it('qué cambia: cuándo vencería y cuántas clases regresan', () => {
    expect(plano(venceHoy('2027-01-12', '2027-01-04'))).toBe('vencería su paquete; hoy vence el 4');
    expect(plano(venceHoy('2027-01-12', '2026-12-28'))).toBe('vencería su paquete; hoy vence el 28 de diciembre');
    expect(venceHoy('2027-01-12', '2027-01-04')).toMatch(/el\u00a04$/); // el día no se queda solo en otro renglón
    expect(clasesQueRegresan(1)).toBe('clase reservada regresa a su paquete');
    expect(clasesQueRegresan(2)).toBe('clases reservadas regresan a su paquete');
    expect([1, 8].map(diasDePausa).map(plano)).toEqual(['1 día', '8 días']);
  });
  it('«Listo»: lo del dibujo; cuántas regresaron, solo si fueron otras', () => {
    const a = { from: '2026-12-14', to: '2026-12-21', regresan: 2 };
    expect(listoAceptada('Mariana', a, 2)).toBe('Listo. El paquete de Mariana queda en pausa del 14 al 21 de diciembre.');
    expect(listoAceptada('Mariana', a, 1)).toBe('Listo. El paquete de Mariana queda en pausa del 14 al 21 de diciembre. Regresó 1 clase.');
    expect(listoAceptada('Mariana', a, 3)).toMatch(/ Regresaron 3 clases\.$/);
    expect(listoAceptada('Mariana', a, 0)).toMatch(/ No regresó ninguna clase\.$/);
    expect(listoAceptada('Mariana', { ...a, to: a.from }, 2)).toBe('Listo. El paquete de Mariana queda en pausa el 14 de diciembre.');
    expect(listoNoSePudo('Mariana')).toBe('Listo. Le avisamos a Mariana que esta vez no se pudo.');
  });
  it('ya empezó: desde cuándo la pidió, con dos puntos (bloque 9, js:265)', () => {
    expect(pidioDesde('2026-12-07')).toBe('La pidió desde el 7 de diciembre: cuenta desde hoy.');
  });
  it('la nota de ella, más chica con más de 90 letras (bloque 9, js:243)', () => {
    expect(notaLarga(`«${'a'.repeat(88)}»`)).toBe(false);
    expect(notaLarga(`«${'a'.repeat(89)}»`)).toBe(true);
    expect(notaLarga('Por viaje')).toBe(false);
  });
  it('«No se puede»: cuántas letras sobran, con «letra» si es una (bloque 9, js:252)', () => {
    expect(notaNoCabe(30)).toBe('Te pasaste por 30 letras. Acórtalo para enviarlo.');
    expect(notaNoCabe(1)).toBe('Te pasaste por 1 letra. Acórtalo para enviarlo.');
  });
});

describe('«no se ha enterado»: qué pasó con su clase', () => {
  const coach = { id: 'm', name: 'María Teresa Ruiz', short: 'Mary Tere', first: 'María', photo: null };
  const c = { time: '20:00', movidaDe: '19:00', coach };
  it('cada caso con su frase; tachada solo si para ella ya no hay clase', () => {
    const paso = (...a: Parameters<typeof loQuePaso>) => {
      const r = loQuePaso(...a);
      return { ...r, texto: plano(r.texto), ...(r.ademas && { ademas: plano(r.ademas) }) };
    };
    expect(paso('clase_cancelada', c)).toEqual({ cancelada: true, texto: 'Se canceló', ademas: ' · con Mary Tere' });
    expect(paso('lugar_cambiado', c)).toEqual({ cancelada: false, texto: 'Cambió su lugar', ademas: ' · con Mary Tere' });
    expect(paso('reserva_cancelada', c)).toEqual({ cancelada: true, texto: 'Se canceló su reserva' });
    expect(paso('clase_movida', c)).toEqual({ cancelada: false, texto: 'Pasó de las 7:00 PM a las 8:00 PM', con: 'con Mary Tere' });
    expect(paso('espera_movida', { ...c, movidaDe: null })).toEqual({ cancelada: false, texto: 'Quedó a las 8:00 PM', con: 'con Mary Tere' });
    expect(loQuePaso('coach_cambiada', c)).toEqual({ cancelada: false, texto: 'Ahora la da Mary Tere' });
  });
  it('el «·» viaja con lo que sigue: el renglón parte antes del punto, nunca después (bloque 9, dif. 9)', () => {
    for (const que of ['clase_cancelada', 'lugar_cambiado'] as const) {
      const { ademas } = loQuePaso(que, c);
      expect(ademas).toBe(' ·\u00a0con\u00a0Mary\u00a0Tere');
    }
  });
  it('« · con Mary Tere» va aparte: si no cabe en el renglón se quita, en vez de salirse del boleto (DESIGN_RULES §6)', () => {
    const paso = loQuePaso('clase_cancelada', c);
    expect(conLoQueCabe(paso, true)).toBe('Se canceló ·\u00a0con\u00a0Mary\u00a0Tere');
    expect(conLoQueCabe(paso, false)).toBe('Se canceló');
    expect(conLoQueCabe(loQuePaso('reserva_cancelada', c), true)).toBe('Se canceló su reserva');
    expect(conLoQueCabe(loQuePaso('clase_cancelada', { ...c, coach: null }), true)).toBe('Se canceló');
  });
  it('cabe si lo que va junto mide lo mismo o menos que el renglón; con algo de más, se quita', () => {
    expect(cabeEnElRenglon(126, 128)).toBe(true);
    expect(cabeEnElRenglon(128, 128)).toBe(true);
    expect(cabeEnElRenglon(128.6, 128)).toBe(false);
    expect(cabeEnElRenglon(157, 128)).toBe(false);
  });
  it('sin coach, solo lo que pasó', () => {
    expect(loQuePaso('clase_cancelada', { ...c, coach: null }).texto).toBe('Se canceló');
    expect(loQuePaso('coach_cambiada', { ...c, coach: null }).texto).toBe('Cambió de coach');
    expect(loQuePaso('lugar_cambiado', { ...c, coach: null }).texto).toBe('Cambió su lugar');
  });
  it('«Ya se enteró» sin red (bloque 9, js:228)', () => {
    expect(NO_SE_GUARDO_SIN_RED).toBe('No se guardó. Revisa tu internet e intenta de nuevo.');
  });
});
