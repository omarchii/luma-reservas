import { describe, expect, it } from 'vitest';
import { birthdayLabel, DIAS as DIAS_ALUMNA, DIAS_TITULO as DIAS_TITULO_ALUMNA, MESES as MESES_ALUMNA, weekdayDateLabel } from '@/lib/alumna/fechas';
import { diaLargo } from '@/lib/alumna/calendario-pausa';
import { diaMesLargo } from '@/lib/alumna/mis-clases-textos';
import { DIAS as DIAS_HORARIO, DIAS_CORTOS as DIAS_CORTOS_HORARIO } from '@/app/panel/ajustes/horario/logica';
import { addDays, studioInstant, timeLabel, weekdayOf } from '@/lib/booking/time';
import * as inicio from '@/lib/equipo/inicio/fechas';
import { DIAS, DIAS_ABREV, DIAS_TITULO, diaConNumero, diaDeMes, fechaLarga, MESES, nombreDelDia } from '@/lib/fechas-es';
import { diaDelVencimiento, fechaDelBoleto } from '@/lib/panel/alumnas/devolver';
import { cumpleanos } from '@/lib/panel/alumnas/secciones';
import { elDia, nombreDelDia as nombreDelDiaClases } from '@/lib/panel/clases/dia';
import { barraDeHoy } from '@/lib/panel/hoy-en-entrar';
import { DAYS, DAYS_SHORT } from '@/lib/settings/hours';

// Copias de 24bac33d: así escribía cada lugar las fechas antes de unirlas.
const DIAS_V = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const DIAS_DOM_V = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES_V = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const viejas = {
  // alumna/fechas.ts:19-22
  birthdayLabel: (iso: string) => {
    const [, m, d] = iso.split('-').map(Number);
    return `${d} de ${MESES_V[m - 1]}`;
  },
  // alumna/fechas.ts:37-39
  weekdayDateLabel: (iso: string) => {
    const [, m, d] = iso.split('-').map(Number);
    return `${DIAS_V[weekdayOf(iso)]} ${d} de ${MESES_V[m - 1]}`;
  },
  // equipo/inicio/fechas.ts:8 y 14; panel/clases/dia.ts:26 (elDia); calendario-pausa.ts:19 (diaYNumero); cambio-vista.ts:18
  diaConNumero: (date: string) => `${DIAS_V[weekdayOf(date)]} ${Number(date.slice(8, 10))}`,
  // alumna/clase.ts:101 (diaCorto); mis-clases-textos.ts:121 (diaYNumero); espera-textos.ts:229; mis-clases-vista.ts:19, 209, 214 y 299;
  // congelar/pausa-estado.tsx:28 (claseDel); panel/reservar.ts:162; booking/notices.ts:36 (diaYHora, sin « a …»)
  diaConNumeroSlice8: (date: string) => `${DIAS_V[weekdayOf(date)]} ${Number(date.slice(8))}`,
  fechaLarga: (date: string) => `${DIAS_V[weekdayOf(date)]} ${Number(date.slice(8, 10))} de ${MESES_V[Number(date.slice(5, 7)) - 1]}`,
  // panel/alumnas/ficha.ts:38-41
  fechaLargaFicha: (date: string) => {
    const [, m, d] = date.split('-').map(Number);
    return `${DIAS_V[weekdayOf(date)]} ${d} de ${MESES_V[m - 1]}`;
  },
  // panel/alumnas/devolver.ts:158-171 (el arreglo empieza en domingo)
  fechaDelBoleto: (fecha: string) => {
    const [a, m, d] = fecha.split('-').map(Number);
    const dia = DIAS_DOM_V[new Date(Date.UTC(a, m - 1, d)).getUTCDay()];
    return `${dia[0].toUpperCase()}${dia.slice(1)} ${d} de ${MESES_V[m - 1]}`;
  },
  diaDelVencimiento: (fecha: string) => {
    const [a, m, d] = fecha.split('-').map(Number);
    return `${DIAS_DOM_V[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]} ${d}`;
  },
  // alumna/mis-clases-textos.ts:142-144
  diaMesLargo: (date: string) => `${Number(date.slice(8))} de ${MESES_V[Number(date.slice(5, 7)) - 1]}`,
  // alumna/calendario-pausa.ts:23-25 (con diaMesLargo)
  diaLargo: (date: string) => `${DIAS_V[weekdayOf(date)]} ${Number(date.slice(8))} de ${MESES_V[Number(date.slice(5, 7)) - 1]}`,
  // panel/hoy-en-entrar.ts:71
  entrar: (dia: string) => `Hoy, ${DIAS_V[weekdayOf(dia)]} ${Number(dia.slice(8, 10))} de ${MESES_V[Number(dia.slice(5, 7)) - 1]}`,
  // dates.ts:58-61 (timeAmPm) y booking/time.ts:73-76 (timeLabel)
  hora: (time: string) => {
    const [h, m] = time.split(':').map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  },
};

/** 900 días seguidos desde `desde`. */
const barrido = (desde: string) => Array.from({ length: 900 }, (_, i) => addDays(desde, i));
const DIAS_A_PROBAR = [...barrido('1995-01-01'), ...barrido('2027-06-01')];

describe('los nombres de meses y días, en un solo lugar (fechas-es.ts)', () => {
  it('los mismos doce meses y siete días (lunes primero) que tenía cada copia', () => {
    expect([...MESES]).toEqual(MESES_V);
    expect([...DIAS]).toEqual(DIAS_V);
    expect([...DIAS_ABREV]).toEqual(['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']);
    // settings/hours.ts:11 (DAYS) y ajustes/horario/logica.ts:14 (DIAS), letra por letra; alumna/fechas.ts:32 lo calculaba así
    expect([...DIAS_TITULO]).toEqual(['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']);
    expect(DIAS_TITULO).toEqual(DIAS_V.map((d) => d.charAt(0).toUpperCase() + d.slice(1)));
  });
  it('la alumna, Ajustes › Horario y el horario de atención reexportan los mismos arreglos (también los días con mayúscula)', () => {
    expect(MESES_ALUMNA).toBe(MESES);
    expect(DIAS_ALUMNA).toBe(DIAS);
    expect(DIAS_CORTOS_HORARIO).toBe(DIAS_ABREV);
    expect(DAYS_SHORT).toBe(DIAS_ABREV);
    expect(DIAS_TITULO_ALUMNA).toBe(DIAS_TITULO);
    expect(DAYS).toBe(DIAS_TITULO);
    expect(DIAS_HORARIO).toBe(DIAS_TITULO);
  });
  it('el barrido incluye el 29 de febrero de 2028', () => {
    expect(DIAS_A_PROBAR).toContain('2028-02-29');
  });
});

describe('cada fecha en palabras da la misma cadena que su copia vieja, día por día', () => {
  it('las cuatro funciones nuevas', () => {
    for (const f of DIAS_A_PROBAR) {
      expect(fechaLarga(f)).toBe(viejas.fechaLarga(f));
      expect(diaDeMes(f)).toBe(viejas.birthdayLabel(f));
      expect(diaConNumero(f)).toBe(viejas.diaConNumero(f));
      expect(diaConNumero(f)).toBe(viejas.diaConNumeroSlice8(f));
      expect(nombreDelDia(f)).toBe(DIAS_V[weekdayOf(f)]);
    }
  });
  it('los nombres de siempre, que ahora salen de fechas-es.ts', () => {
    for (const f of DIAS_A_PROBAR) {
      expect(weekdayDateLabel(f)).toBe(viejas.weekdayDateLabel(f));
      expect(birthdayLabel(f)).toBe(viejas.birthdayLabel(f));
      expect(cumpleanos(f)).toBe(viejas.birthdayLabel(f));
      expect(diaMesLargo(f)).toBe(viejas.diaMesLargo(f));
      expect(diaLargo(f)).toBe(viejas.diaLargo(f));
      expect(inicio.fechaLarga(f)).toBe(viejas.fechaLarga(f));
      expect(inicio.fechaLarga(f)).toBe(viejas.fechaLargaFicha(f));
      expect(inicio.diaConNumero(f)).toBe(viejas.diaConNumero(f));
      expect(inicio.nombreDelDia(f)).toBe(DIAS_V[weekdayOf(f)]);
      expect(elDia(f)).toBe(viejas.diaConNumero(f));
      expect(nombreDelDiaClases(f)).toBe(DIAS_V[weekdayOf(f)]);
      expect(fechaDelBoleto(f)).toBe(viejas.fechaDelBoleto(f));
      expect(diaDelVencimiento(f)).toBe(viejas.diaDelVencimiento(f));
    }
  });
  it('la barra de Entrar escribe «Hoy, …» igual que antes', () => {
    for (const f of DIAS_A_PROBAR) expect(barraDeHoy([], studioInstant(f, '10:00')).fecha).toBe(viejas.entrar(f));
  });
  it('la hora «7:00 AM» es una sola: timeLabel, en los 1440 minutos', () => {
    for (let min = 0; min < 1440; min++) {
      const t = `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
      expect(timeLabel(t)).toBe(viejas.hora(t));
    }
  });
});
