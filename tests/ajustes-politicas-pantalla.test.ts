import { describe, expect, it } from 'vitest';
import { GRUPOS_POLITICAS, type ReglaCambiada, type Unidad } from '@/lib/equipo/politicas';
import * as P from '@/lib/panel/ajustes/politicas';

const num = (clave: string, valor: number, extra: Partial<P.ReglaNumero> = {}): P.ReglaNumero => ({
  clave, titulo: 'X', tipo: 'numero', unidad: 'horas', min: 0, max: 72, valor, marca: 'm', conFecha: false, programado: null, ...extra,
});
const dice = (clave: string, v: number, unidad: Unidad = 'horas') => P.valorTexto({ clave, unidad }, v);
const cambio = (regla: ReglaCambiada['regla'], extra: Partial<ReglaCambiada> = {}): ReglaCambiada => ({ regla, antes: null, cambio: true, enTextos: [], aviso: null, ...extra });

describe('Políticas: cada regla tiene cómo decirse', () => {
  it('las 15 de número traen su valor y su pregunta (una regla nueva del esquema no sale sin texto)', () => {
    const numeros = GRUPOS_POLITICAS.flatMap((g) => g.reglas).filter((d) => d.unidad);
    expect(numeros).toHaveLength(15);
    for (const d of numeros) {
      expect(P.COMO_SE_DICE[d.clave], d.clave).toBeTypeOf('function');
      expect(P.PREGUNTA[d.clave], d.clave).toMatch(/^¿.+\?$/);
    }
  });

  it('el valor, como lo dice el dibujo (los `u` de POL, p3-linea.js:220-235)', () => {
    expect(dice('cierraMinutos', 0)).toBe('Hasta que empieza');
    expect(dice('cierraMinutos', 15)).toBe('15 min antes');
    expect(dice('cancelarHoras', 6)).toBe('Hasta 6 horas antes');
    expect(dice('cancelarHoras', 1)).toBe('Hasta 1 hora antes');
    expect(dice('esperaDejaDeOfrecerMinutos', 90)).toBe('Hasta 1 h 30 min antes');
    expect(dice('esperaDejaDeOfrecerMinutos', 60)).toBe('Hasta 1 h antes');
    expect(dice('ilimitadoPorDia', 1)).toBe('1 clase');
    expect(dice('pocasClases', 2)).toBe('Al llegar a 2');
    expect(dice('venceAvisoDias', 1)).toBe('1 día antes');
    expect(dice('listaAbreMinutos', 0)).toBe('Desde que empieza');
    expect(dice('saludDiasAtras', 0)).toBe('Solo hoy');
    expect(dice('saludDiasAtras', 2)).toBe('Hoy y 2 días atrás');
    expect(dice('otraRegla', 4, 'días')).toBe('4 días');
  });

  it('− y + van por su paso y se apagan en la orilla', () => {
    const r = num('cierraMinutos', 0, { min: 0, max: 240 });
    expect(P.siguiente(r, 0, -1)).toBeNull();
    expect(P.siguiente(r, 0, 1)).toBe(15);
    expect(P.siguiente(r, 235, 1)).toBe(240);
    expect(P.siguiente(r, 240, 1)).toBeNull();
    expect(P.siguiente(num('pocasClases', 2, { min: 1, max: 10 }), 2, 1)).toBe(3);
  });

  it('la hoja: el botón dice cómo queda («Guardar: » y el valor; al subir las horas, «Seguir: »); bajo el número, lo de hoy', () => {
    const r = num('cancelarHoras', 6, { titulo: 'Cancela sin perder su clase', conFecha: true });
    expect(P.textoBoton(r, 6)).toBeNull();
    expect(P.textoBoton(r, 8)).toBe('Seguir: hasta 8 horas antes');
    expect(P.textoBoton(r, 4)).toBe('Guardar: hasta 4 horas antes');
    expect(P.pideDesde(r, 8)).toBe(true);
    expect(P.pideDesde(r, 4)).toBe(false);
    expect(P.pideDesde(num('recordatorioHoras', 3), 4)).toBe(false);
    // La tabla de la tarjeta `e3-boton` (las 14 reglas) y «Renovación» (4b).
    const tabla: [string, number, string][] = [
      ['cierraMinutos', 0, 'Guardar: hasta que empieza'], ['llegaMinutosAntes', 15, 'Guardar: 15 min antes'],
      ['esperaMinutosOferta', 35, 'Guardar: 35 min'], ['esperaDejaDeOfrecerMinutos', 0, 'Guardar: hasta que empieza'],
      ['ilimitadoPorDia', 2, 'Guardar: 2 clases'], ['pausaDiasMax', 20, 'Guardar: 20 días'], ['recordatorioHoras', 4, 'Guardar: 4 horas antes'],
      ['venceAvisoDias', 6, 'Guardar: 6 días antes'], ['pocasClases', 3, 'Guardar: al llegar a 3'], ['listaAbreMinutos', 35, 'Guardar: 35 min antes'],
      ['saludDiasAtras', 0, 'Guardar: solo hoy'], ['sinVenirDias', 35, 'Guardar: después de 35 días'], ['nuevaDias', 35, 'Guardar: sus primeros 35 días'],
      ['renuevaDias', 35, 'Guardar: hasta 35 días después'],
    ];
    for (const [clave, v, t] of tabla) expect(P.textoBoton(num(clave, v + 1), v), clave).toBe(t);
    expect(P.textoBoton(r, 4)).toBe('Guardar: hasta 4 horas antes');
    expect(P.bajoElNumero(r, 6)).toBe('Como está hoy');
    expect(P.bajoElNumero(r, 7)).toBe('Hoy: hasta 6 horas antes');
    expect(P.preguntaDe(r)).toBe('¿Hasta cuándo cancela sin perderla?');
    expect(P.preguntaDe(num('otraRegla', 1, { titulo: 'Algo nuevo' }))).toBe('¿Algo nuevo?');
  });

  it('el interruptor dice qué pasa ahora', () => {
    expect(P.fraseInterruptor('esperaEnsenaLugar', 'Enseñarle su lugar en la fila', true)).toBe('Cada alumna ya ve su lugar en la fila.');
    expect(P.fraseInterruptor('ilimitadoTardeGastaDia', 'Cancelar tarde gasta su día', false)).toBe('Cancelar tarde ya no gasta su clase del día.');
    expect(P.fraseInterruptor('otra', 'Algo nuevo', true)).toBe('Algo nuevo: sí.');
  });

  it('metas: las de elegir, el botón y cómo se dicen', () => {
    expect(P.opcionesMetas([1, 10, 25, 300])).toEqual([1, 5, 10, 25, 50, 75, 100, 150, 200, 300]);
    expect(P.alternarMeta([1, 10], 5)).toEqual([1, 5, 10]);
    expect(P.alternarMeta([1, 5, 10], 5)).toEqual([1, 10]);
    const hoy = [1, 10, 25, 50, 75, 100];
    expect(P.botonMetas(hoy, [100, 75, 50, 25, 10, 1])).toEqual({ texto: 'Cambia alguna primero', puede: false });
    expect(P.botonMetas(hoy, [])).toEqual({ texto: 'Elige al menos una', puede: false });
    expect(P.botonMetas(hoy, [1, 5, 10, 25, 50, 75, 100])).toEqual({ texto: 'Guardar 7 metas', puede: true });
    expect(P.botonMetas(hoy, [10])).toEqual({ texto: 'Guardar 1 meta', puede: true });
    expect(P.metasTexto(hoy)).toBe('1, 10, 25, 50, 75 y 100 clases');
    expect(P.metasTexto([1000])).toBe('1,000 clases');
  });

  it('el «Listo» de cada tipo (`t3`, p3-linea.js:244-246)', () => {
    const cancelar = num('cancelarHoras', 6, { titulo: 'Cancela sin perder su clase', conFecha: true });
    expect(P.textoListo(cambio({ ...cancelar, valor: 5 }))).toBe('Listo. Cancela sin perder su clase: hasta 5 horas antes.');
    expect(P.textoListo(cambio({ clave: 'metas', titulo: 'Las metas que se festejan', tipo: 'metas', valor: [1, 5], marca: 'm' }))).toBe('Listo. Ya son 2 metas.');
    expect(P.textoListo(cambio({ clave: 'metas', titulo: 'Las metas que se festejan', tipo: 'metas', valor: [25], marca: 'm' }))).toBe('Listo. Ya es 1 meta.');
    expect(P.textoListo(cambio({ clave: 'esperaSinTurnos', titulo: 'Sin turnos: es de quien lo tome', tipo: 'interruptor', valor: true, marca: 'm' }))).toBe(
      'Listo. El lugar libre ya es de quien lo tome primero.',
    );
  });

  it('los renglones de apoyo que se quedan (D-54, decisión del usuario del 2026-12-11; grupo F)', () => {
    expect(P.apoyoDe('cancelarHoras')).toBe('Después de eso, la clase se le descuenta.');
    expect(P.apoyoDe('venceAvisoDias')).toBe('Desde ese día sale en Vencen pronto, en Alumnas.');
    expect(P.apoyoDe('sinVenirDias')).toBe('Sale en Sin venir, en Alumnas y en el Inicio.');
    expect(P.apoyoDe('nuevaDias')).toBe('Sale en Nuevas, en Alumnas y en el Inicio.');
    expect(P.apoyoDe('renuevaDias')).toBe('Los meses pasados se vuelven a contar con este plazo.');
    // Acceso, página 4 (1798122886-9e0f, 2026-12-24).
    expect(P.apoyoDe('recordatorioHoras')).toBe('Le llega a su celular, no por correo.');
    for (const k of ['cierraMinutos', 'ilimitadoPorDia', 'pausaDiasMax', 'pocasClases', 'listaAbreMinutos']) expect(P.apoyoDe(k), k).toBeNull();
    expect(P.apoyoConLupa('sinVenirDias')).toBe(true);
    expect(P.apoyoConLupa('nuevaDias')).toBe(true);
    expect(P.apoyoConLupa('renuevaDias')).toBe(true);
    expect(P.apoyoConLupa('cancelarHoras')).toBe(false);
  });

  it('«Para seguimiento»: «Sin venir» de 7 a 180 y «Nuevas» de 1 a 90, de 5 en 5', () => {
    expect(dice('sinVenirDias', 30, 'días')).toBe('Después de 30 días');
    expect(dice('nuevaDias', 30, 'días')).toBe('Sus primeros 30 días');
    expect(P.siguiente(num('sinVenirDias', 30, { min: 7, max: 180 }), 30, 1)).toBe(35);
    expect(P.siguiente(num('sinVenirDias', 180, { min: 7, max: 180 }), 180, 1)).toBeNull();
    expect(P.siguiente(num('nuevaDias', 5, { min: 1, max: 90 }), 5, -1)).toBe(1);
  });

  it('«Renovación», de 7 a 90, de 5 en 5 (spec 4b §7.4)', () => {
    const r = num('renuevaDias', 30, { titulo: 'Renovación', unidad: 'días', min: 7, max: 90 });
    expect(dice('renuevaDias', 30, 'días')).toBe('Hasta 30 días después');
    expect(P.preguntaDe(r)).toBe('¿Cuántos días tiene para renovar?');
    expect([P.siguiente(r, 30, 1), P.siguiente(r, 30, -1), P.siguiente(r, 10, -1), P.siguiente(r, 7, -1), P.siguiente(r, 90, 1)]).toEqual([35, 25, 7, null, null]);
    expect(P.textoListo(cambio({ ...r, valor: 35 }))).toBe('Listo. Renovación: hasta 35 días después.');
  });

  it('«¿Desde cuándo vale?»: hoy, en una semana y en dos; el botón y el renglón', () => {
    expect(P.fechasDesde('2026-12-11')).toEqual([
      { value: '2026-12-11', label: 'Hoy' },
      { value: '2026-12-18', label: 'Vie 18 dic' },
      { value: '2026-12-25', label: 'Vie 25 dic' },
    ]);
    expect(P.botonDesde('2026-12-11', '2026-12-11')).toBe('Guardar, desde hoy');
    expect(P.botonDesde('2026-12-11', '2026-12-18')).toBe('Guardar, desde el vie 18 dic');
    const r = num('cancelarHoras', 6, { titulo: 'Cancela sin perder su clase', conFecha: true });
    expect(P.bajoTituloDesde(r, 8)).toBe('Cancela sin perder su clase: hasta 8 horas antes');
    // Un solo renglón: con reservas, el tiempo; sin reservas y otra fecha, lo de hoy; con Hoy y sin reservas, ninguno.
    expect(P.renglonDesde({ reservas: 12, alumnas: 9 }, false)).toEqual({ icono: 'user', texto: 'Les queda menos tiempo para cancelar sin perderla.' });
    expect(P.renglonDesde({ reservas: 1, alumnas: 1 }, true)).toEqual({ icono: 'user', texto: 'Le queda menos tiempo para cancelar sin perderla.' });
    expect(P.renglonDesde({ reservas: 0, alumnas: 0 }, true)).toEqual({ icono: 'cal', texto: 'Hasta ese día vale lo de hoy.' });
    expect(P.renglonDesde(null, true)).toEqual({ icono: 'cal', texto: 'Hasta ese día vale lo de hoy.' });
    expect(P.renglonDesde({ reservas: 0, alumnas: 0 }, false)).toBeNull();
    expect(P.etiquetaReservas(1)).toBe('reserva ya hecha');
    expect(P.etiquetaReservas(12)).toBe('reservas ya hechas');
    expect(P.etiquetaAlumnas(1)).toBe('alumna');
    expect(P.etiquetaAlumnas(9)).toBe('alumnas');
  });

  it('«Ya quedó guardado»: el aviso, el «Listo» y los Términos', () => {
    const cancelar = num('cancelarHoras', 6, { titulo: 'Cancela sin perder su clase', conFecha: true });
    const programada = { ...cancelar, programado: { valor: 8, desde: '2026-12-18' } };
    expect(P.resumenCambio(cambio(programada))).toBe('Cancela sin perder su clase: hasta 8 horas antes desde el 18 dic.');
    expect(P.textoListo(cambio(programada))).toBe('Listo. Cancela sin perder su clase: hasta 8 horas antes desde el 18 dic.');
    expect(P.textoListo(cambio({ ...cancelar, valor: 8 }))).toBe('Listo. Cancela sin perder su clase: hasta 8 horas antes.');
    expect(P.usanLaApp(12)).toBe('alumnas usan la app');
    expect(P.usanLaApp(1)).toBe('alumna usa la app');
    expect(P.enLaCampana(12)).toBe('Les llega un aviso en su app.');
    expect(P.enLaCampana(1)).toBe('Le llega un aviso en su app.');
    expect(P.botonAvisar({ tipo: 'cambia', alumnas: 12 })).toBe('Avisar a las 12 alumnas');
    expect(P.botonAvisar({ tipo: 'cambia', alumnas: 1 })).toBe('Avisarle a la alumna');
    expect(P.botonAvisar({ tipo: 'yaNoCambia', alumnas: 12 })).toBe('Avisarles que ya no cambia');
    expect(P.textoAvisadas(12)).toBe('Listo. Les avisamos a 12 alumnas.');
    expect(P.NO_SE_AVISO).toBe('No se pudo avisar. Revisa tu internet y vuelve a intentar.');
  });

  it('«Deshacer» solo si se escribió algo y antes no había un cambio para otro día', () => {
    expect(P.conDeshacer({ cambio: true }, false)).toBe(true);
    expect(P.conDeshacer({ cambio: false }, false)).toBe(false); // guardar lo mismo: no se escribió nada
    expect(P.conDeshacer({ cambio: true }, true)).toBe(false); // borraría el cambio de antes
  });

  it('el cambio guardado para otro día: el renglón, la liga y lo de después', () => {
    const r = num('cancelarHoras', 6, { titulo: 'Cancela sin perder su clase', conFecha: true, programado: { valor: 8, desde: '2026-12-18' } });
    expect(P.programadoTexto(r)).toBe('Cambia a 8 horas el 18 dic');
    expect(P.programadoTexto(num('cancelarHoras', 6))).toBeNull();
    expect(P.quitarCambioTexto(r)).toBe('Quitar el cambio del 18 dic');
    expect(P.quitarCambioTexto(num('cancelarHoras', 6))).toBeNull();
    expect(P.QUITANDO).toBe('Quitando el cambio…');
    expect(P.NO_SE_QUITO).toBe('No se pudo quitar. Revisa tu internet y vuelve a intentar.');
    expect(P.yaNoCambia('2026-12-18')).toBe('Ya no cambia el 18 dic');
    expect(P.listoYaNoCambia('2026-12-18')).toBe('Listo. Ya no cambia el 18 dic.');
    expect(P.sabianDelCambio(12)).toBe('alumnas sabían del cambio');
  });
});
