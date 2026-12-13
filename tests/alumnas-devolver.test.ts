import { describe, expect, it } from 'vitest';
import type { ClaseFicha, Ficha } from '@/lib/equipo/ficha';
import { DIAS_VENCIDO, MOTIVOS_DEVOLVER, MOTIVO_TEXTO } from '@/lib/equipo/saldo';
import {
  DEVOLVER_VACIO,
  DIAS_OPCIONES,
  MOTIVOS_DEVOLVER_OPCIONES,
  abajoDelBoleto,
  textoDelVencimiento,
  textoVencidoSinPermiso,
  tituloVencidoSinPermiso,
  VENCE_HOY_DALE_DIAS,
  VENCE_HOY_PIDESELA,
  avisoDevuelta,
  botonDevolver,
  diaDelVencimiento,
  entradaDevolver,
  fechaDelBoleto,
  queDevolver,
  quedanTrasDevolver,
  textoDevuelta,
  yaSeHabiaDevuelto,
} from '@/lib/panel/alumnas/devolver';

const JOSE = { id: 'co-1', name: 'José Pérez', short: 'José', first: 'José', photo: 'https://fotos.prueba/jose-sm.webp' };
const clase = (o: Partial<ClaseFicha> = {}): ClaseFicha => ({
  bookingId: 'b-1', classId: 'c-1', localDate: '2026-12-02', time: '09:00', coach: 'José Pérez', coachVista: JOSE, status: 'falta',
  devuelta: false, paqueteVencido: false, paqueteVenceHoy: false, delIlimitado: false, puedeDevolver: true, puedeCambiar: false, reformerId: 'r-1', reformerNumber: 1, ...o,
});
const PUEDE = { reservar: true, vender: true, cortesia: true, ajustar: true, devolver: true, devolverVencido: true, nota: true, datos: true };
const ficha = (o: Partial<Ficha> = {}): Ficha => ({
  alumna: { id: 'st-1', name: 'Sofía', lastName: 'Herrera', email: 's@prueba.mx', phone: null, birthDate: null, memberSince: null, image: null },
  sena: null,
  saldo: {} as Ficha['saldo'],
  paquete: {
    id: 'p-1', name: '12 clases', classes: 12, startsOn: '2026-11-20', expiresOn: '2026-12-19', vencido: false, quedan: 8,
    circulos: [{ estado: 'perdida', bookingId: 'b-1', puedeDevolver: true }, { estado: 'queda' }],
  },
  enFila: [], porEmpezar: [], clases: { proximas: [], pasadas: [clase()] }, salud: null, nota: null, puede: PUEDE, paquetesParaVender: [],
  // De la tarea 1: el día del estudio, las reglas que lee «Reservarle» y los días abiertos (aquí no se usan).
  hoy: '2026-12-09', reglas: { abreDias: 7, ilimitadoPorDia: 1 }, abiertos: [], clasesTomadas: 0,
  ...o,
});

describe('copias de saldo.ts (lee la base: no se importa en el navegador)', () => {
  it('los motivos, sus textos y los días son los del servidor', () => {
    expect(MOTIVOS_DEVOLVER_OPCIONES.map((m) => m.value)).toEqual([...MOTIVOS_DEVOLVER]);
    for (const m of MOTIVOS_DEVOLVER_OPCIONES) expect(m.label).toBe(MOTIVO_TEXTO[m.value]);
    expect(DIAS_OPCIONES.map((d) => Number(d.value))).toEqual([...DIAS_VENCIDO]);
    expect(DIAS_OPCIONES.map((d) => d.label)).toEqual(['7 días', '15 días', '30 días']);
  });
});

describe('queDevolver', () => {
  it('una falta del paquete que usa: la pregunta con los números de hoy y de después', () => {
    expect(queDevolver(ficha(), 'b-1')).toEqual({ tipo: 'pregunta', clase: clase(), vencido: false, venceHoy: false, numeros: { hoy: 8, despues: 9 }, vence: '2026-12-19' });
  });
  it('una que canceló tarde también se pregunta', () => {
    const f = ficha({ clases: { proximas: [], pasadas: [clase({ status: 'cancelada_tarde' })] } });
    expect(queDevolver(f, 'b-1')).toMatchObject({ tipo: 'pregunta', numeros: { hoy: 8, despues: 9 } });
  });
  it('un círculo perdido que ya no está entre las pasadas: pregunta sin boleto', () => {
    const f = ficha({ clases: { proximas: [], pasadas: [] } });
    expect(queDevolver(f, 'b-1')).toMatchObject({ tipo: 'pregunta', clase: null, numeros: { hoy: 8, despues: 9 } });
  });
  it('una clase de otro paquete (no está en los círculos): sin números', () => {
    const f = ficha({ clases: { proximas: [], pasadas: [clase({ bookingId: 'b-9' })] } });
    expect(queDevolver(f, 'b-9')).toMatchObject({ tipo: 'pregunta', numeros: null, vence: null });
  });
  it('vencido con permiso: pregunta con días y sin números', () => {
    const f = ficha({
      paquete: { ...ficha().paquete!, vencido: true, quedan: 0, expiresOn: '2026-12-05' },
      clases: { proximas: [], pasadas: [clase({ paqueteVencido: true })] },
    });
    expect(queDevolver(f, 'b-1')).toMatchObject({ tipo: 'pregunta', vencido: true, numeros: null, vence: '2026-12-05' });
  });
  it('el último día del paquete ya cuenta como vencido (caso 3 del dinero, 2026-12-12): con días y sin números', () => {
    // Sin boleto (el círculo perdido): lo dice la fecha de su paquete y el día de la ficha.
    const ultimo = ficha({ paquete: { ...ficha().paquete!, expiresOn: '2026-12-09' }, clases: { proximas: [], pasadas: [] } });
    expect(queDevolver(ultimo, 'b-1')).toEqual({ tipo: 'pregunta', clase: null, vencido: true, venceHoy: true, numeros: null, vence: '2026-12-09' });
    // Sin el permiso del vencido: el aviso de Recepción.
    expect(queDevolver({ ...ultimo, puede: { ...PUEDE, devolverVencido: false } }, 'b-1')).toEqual({ tipo: 'vencido_sin_permiso', clase: null, vence: '2026-12-09', venceHoy: true });
    // La víspera, vigente.
    const vispera = ficha({ paquete: { ...ficha().paquete!, expiresOn: '2026-12-10' }, clases: { proximas: [], pasadas: [] } });
    expect(queDevolver(vispera, 'b-1')).toMatchObject({ tipo: 'pregunta', vencido: false, numeros: { hoy: 8, despues: 9 } });
  });
  it('vence hoy (caso 12 del dinero, aprobado el 2026-12-12): lo dice la clase, también la de otro paquete; antes de hoy, no', () => {
    const hoyMismo = ficha({ clases: { proximas: [], pasadas: [clase({ paqueteVencido: true, paqueteVenceHoy: true })] } });
    expect(queDevolver(hoyMismo, 'b-1')).toMatchObject({ tipo: 'pregunta', vencido: true, venceHoy: true });
    const otro = ficha({ clases: { proximas: [], pasadas: [clase({ bookingId: 'b-9', paqueteVencido: true, paqueteVenceHoy: true })] } });
    expect(queDevolver(otro, 'b-9')).toMatchObject({ tipo: 'pregunta', vencido: true, venceHoy: true, vence: null });
    expect(queDevolver({ ...hoyMismo, puede: { ...PUEDE, devolverVencido: false } }, 'b-1')).toMatchObject({ tipo: 'vencido_sin_permiso', venceHoy: true });
    const antes = ficha({ clases: { proximas: [], pasadas: [clase({ paqueteVencido: true })] } });
    expect(queDevolver(antes, 'b-1')).toMatchObject({ vencido: true, venceHoy: false });
    // Vigente: nunca «vence hoy».
    expect(queDevolver(ficha(), 'b-1')).toMatchObject({ vencido: false, venceHoy: false });
  });
  it('los textos del último día, en presente', () => {
    expect(VENCE_HOY_DALE_DIAS).toBe('Su paquete vence hoy: dale días.');
    expect(VENCE_HOY_PIDESELA).toBe('Pídele a Gerencia que se la devuelva con más días.');
    expect(tituloVencidoSinPermiso('Karla', true)).toBe('El paquete de Karla vence hoy');
    expect(tituloVencidoSinPermiso('Karla', false)).toBe('El paquete de Karla ya venció');
  });
  it('vencido de otro paquete: pregunta con días, sin números ni fecha', () => {
    const f = ficha({ clases: { proximas: [], pasadas: [clase({ bookingId: 'b-9', paqueteVencido: true })] } });
    expect(queDevolver(f, 'b-9')).toMatchObject({ tipo: 'pregunta', vencido: true, numeros: null, vence: null });
  });
  it('vencido sin permiso: el aviso de Recepción', () => {
    const f = ficha({
      puede: { ...PUEDE, devolverVencido: false },
      clases: { proximas: [], pasadas: [clase({ paqueteVencido: true, puedeDevolver: false })] },
    });
    expect(queDevolver(f, 'b-1')).toMatchObject({ tipo: 'vencido_sin_permiso', vence: '2026-12-19' });
    // De otro paquete: sin fecha.
    const otro = ficha({ puede: { ...PUEDE, devolverVencido: false }, clases: { proximas: [], pasadas: [clase({ bookingId: 'b-9', paqueteVencido: true, puedeDevolver: false })] } });
    expect(queDevolver(otro, 'b-9')).toMatchObject({ tipo: 'vencido_sin_permiso', vence: null });
    // Sin boleto (el círculo perdido de un paquete vencido que ya no está entre las pasadas): el mismo aviso.
    const sinBoleto = ficha({
      puede: { ...PUEDE, devolverVencido: false },
      paquete: { ...ficha().paquete!, vencido: true, quedan: 0 },
      clases: { proximas: [], pasadas: [] },
    });
    expect(queDevolver(sinBoleto, 'b-1')).toEqual({ tipo: 'vencido_sin_permiso', clase: null, vence: '2026-12-19', venceHoy: false });
    // Del Ilimitado (`delIlimitado`, tarea 1), aunque esté vencido: ni Gerencia la devuelve, no se manda a pedírsela.
    const ilimitado = ficha({
      puede: { ...PUEDE, devolverVencido: false },
      paquete: null,
      clases: { proximas: [], pasadas: [clase({ paqueteVencido: true, delIlimitado: true, puedeDevolver: false })] },
    });
    expect(queDevolver(ilimitado, 'b-1')).toEqual({ tipo: 'no' });
  });
  it('ya devuelta, no perdida, Ilimitado, sin permiso o que no existe: nada que devolver (la hoja no se abre)', () => {
    expect(queDevolver(ficha({ clases: { proximas: [], pasadas: [clase({ devuelta: true, puedeDevolver: false })] } }), 'b-1')).toEqual({ tipo: 'no' });
    expect(queDevolver(ficha({ paquete: null, clases: { proximas: [], pasadas: [clase({ status: 'tomada', puedeDevolver: false })] } }), 'b-1')).toEqual({
      tipo: 'no',
    });
    expect(queDevolver(ficha({ paquete: null, clases: { proximas: [], pasadas: [clase({ status: 'reservada', puedeDevolver: false })] } }), 'b-1')).toMatchObject({ tipo: 'no' });
    expect(queDevolver(ficha({ paquete: null, clases: { proximas: [], pasadas: [clase({ delIlimitado: true, puedeDevolver: false })] } }), 'b-1')).toEqual({ tipo: 'no' });
    expect(queDevolver(ficha({ puede: { ...PUEDE, devolver: false } }), 'b-1')).toEqual({ tipo: 'no' });
    // Sin «Devolver una clase», tampoco con el paquete vencido aunque tenga el permiso del vencido.
    expect(
      queDevolver(ficha({ puede: { ...PUEDE, devolver: false }, clases: { proximas: [], pasadas: [clase({ paqueteVencido: true })] } }), 'b-1'),
    ).toMatchObject({ tipo: 'no' });
    expect(queDevolver(ficha(), 'b-x')).toEqual({ tipo: 'no' });
    // Un círculo tomado (o el de una que ya se devolvió) sin su clase entre las pasadas: tampoco.
    const tomada = ficha({ paquete: { ...ficha().paquete!, circulos: [{ estado: 'tomada', bookingId: 'b-1' }] }, clases: { proximas: [], pasadas: [] } });
    expect(queDevolver(tomada, 'b-1')).toEqual({ tipo: 'no' });
  });
});

describe('lo que manda y lo que dice', () => {
  it('sin motivo no manda nada; vigente sin días; vencido con los días elegidos', () => {
    expect(entradaDevolver('st-1', 'b-1', DEVOLVER_VACIO, false)).toBeNull();
    expect(entradaDevolver('st-1', 'b-1', DEVOLVER_VACIO, true)).toBeNull();
    expect(entradaDevolver('st-1', 'b-1', { motivo: 'se_enfermo', dias: '7' }, false)).toEqual({ studentId: 'st-1', bookingId: 'b-1', motivo: 'se_enfermo' });
    for (const d of DIAS_OPCIONES) {
      expect(entradaDevolver('st-1', 'b-1', { motivo: 'otro', dias: d.value }, true)).toEqual({ studentId: 'st-1', bookingId: 'b-1', motivo: 'otro', dias: Number(d.value) });
    }
  });
  it('los días arrancan en 7 y ningún motivo elegido', () => {
    expect(DEVOLVER_VACIO).toEqual({ motivo: null, dias: '7' });
  });
  it('el botón nombra el resultado (p2-linea.js:231)', () => {
    expect(botonDevolver(DEVOLVER_VACIO, false)).toEqual({ texto: 'Elige el motivo', listo: false });
    expect(botonDevolver(DEVOLVER_VACIO, true)).toEqual({ texto: 'Elige el motivo', listo: false });
    expect(botonDevolver({ motivo: 'cortesia', dias: '7' }, false)).toEqual({ texto: 'Sí, devolvérsela', listo: true });
    expect(botonDevolver({ motivo: 'cortesia', dias: '30' }, true)).toEqual({ texto: 'Devolvérsela, con 30 días', listo: true });
  });
  it('«Listo» con lo que le queda (p2-linea.js:226), en singular y plural', () => {
    expect(textoDevuelta('Sofía', 9)).toBe('Listo. A Sofía le quedan 9 clases.');
    expect(textoDevuelta('Mónica', 1)).toBe('Listo. A Mónica le queda 1 clase.');
  });
  it('el «Listo» dice lo del paquete al que regresa, como lo enseñó la hoja; vencido, 1; sin números, el del servidor', () => {
    // Con otro paquete de 12 en fila el servidor diría 21 (`clasesQuedan` suma todos); la hoja dijo «le van a quedar 9».
    expect(quedanTrasDevolver({ hoy: 8, despues: 9 }, false, 21)).toBe(9);
    expect(quedanTrasDevolver(null, true, 21)).toBe(1);
    expect(quedanTrasDevolver(null, false, 21)).toBe(21);
  });
  it('«Deshacer» solo si el servidor dice que se puede (C7: se movió la fila, no)', () => {
    const r = { adjustmentId: 'aj-1', puedeDeshacer: true, quedan: 21, vence: '2026-12-19' };
    expect(avisoDevuelta('Sofía', { hoy: 8, despues: 9 }, false, r)).toEqual({ texto: 'Listo. A Sofía le quedan 9 clases.', deshacer: { adjustmentId: 'aj-1' } });
    expect(avisoDevuelta('Sofía', { hoy: 8, despues: 9 }, false, { ...r, puedeDeshacer: false })).toEqual({ texto: 'Listo. A Sofía le quedan 9 clases.', deshacer: null });
    // Con el paquete vencido también lleva «Deshacer» (D-T10 = A, 2026-12-09).
    expect(avisoDevuelta('Mónica', null, true, r)).toEqual({ texto: 'Listo. A Mónica le queda 1 clase.', deshacer: { adjustmentId: 'aj-1' } });
  });
  it('tras la red caída, «ya se le devolvió» quiere decir que el primer envío sí se guardó', () => {
    expect(yaSeHabiaDevuelto('Esa clase ya se le devolvió.', true)).toBe(true);
    expect(yaSeHabiaDevuelto('Esa clase ya se le devolvió.', false)).toBe(false);
    expect(yaSeHabiaDevuelto('Esa clase no se perdió: no hay nada que devolver.', true)).toBe(false);
  });
  it('el boleto y el vencimiento como el dibujo', () => {
    expect(fechaDelBoleto('2026-12-02')).toBe('Miércoles 2 de diciembre');
    expect(fechaDelBoleto('2026-12-04')).toBe('Viernes 4 de diciembre');
    expect(diaDelVencimiento('2026-12-05')).toBe('sábado 5');
    expect(abajoDelBoleto('falta')).toBe('Faltó a esta clase');
    // La cancelada tarde, como el dibujo de lo apartado (grupo E, punto 7, aprobado el 2026-12-12).
    expect(abajoDelBoleto('cancelada_tarde')).toBe('Canceló tarde esta clase');
    expect(abajoDelBoleto('tomada')).toBeNull();
  });
  it('el renglón del vencimiento, con fecha o sin ella (clase de otro paquete; grupo E, 2026-12-12)', () => {
    expect(textoDelVencimiento('2026-12-08')).toBe('Su paquete venció el martes 8: dale días.');
    expect(textoDelVencimiento(null)).toBe('Ese paquete ya venció: dale días.');
  });
});

describe('Recepción con el paquete vencido', () => {
  it('el texto que eligió el usuario, con el día en que venció; sin la fecha, el del dibujo de lo apartado (grupo E)', () => {
    expect(textoVencidoSinPermiso('2026-12-05')).toBe('Su paquete venció el sábado 5. Pídele a Gerencia que se la devuelva.');
    expect(textoVencidoSinPermiso(null)).toBe('Ese paquete ya venció. Pídele a Gerencia que se la devuelva.');
  });
});
