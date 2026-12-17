import { describe, expect, it } from 'vitest';
import * as z from 'zod';
import { CORREO_INCOMPLETO, correoCompleto } from '@/lib/alumna/correo-valido';
import { CORREO_LISTO, DATOS, SALUD_TEXTOS, correoListoPc, fechaDePartes, mensajeBorrarCuenta, mensajeCorreoTomado, partesDeFecha } from '@/lib/alumna/mis-datos';

describe('la revisión del correo, la misma de Entrar', () => {
  it('pide algo antes y después de la arroba y un punto', () => {
    expect(correoCompleto('sofi.mtz@prueba.mx')).toBe(true);
    expect(correoCompleto('sofi.mtz@outlook')).toBe(false);
    expect(correoCompleto('sofi mtz@prueba.mx')).toBe(false);
    expect(correoCompleto('')).toBe(false);
    expect(CORREO_INCOMPLETO).toBe('A ese correo le falta algo. ¿Lo revisas?');
  });

  // T17-1: lo que Better Auth rechaza (`z.email()`, 400 INVALID_EMAIL) la pantalla también lo para con CORREO_INCOMPLETO;
  // si no, cae en el error del servidor (Entrar y el paso 1 de Crea tu cuenta, spec §5.1).
  it('rechaza lo mismo que Better Auth', () => {
    for (const malo of ['ana@gmail.c', 'a..b@x.com', 'josé@x.com', '.ana@x.com', 'ana.@x.com', 'ana@x..com', 'ana@-x.com']) {
      expect(correoCompleto(malo), malo).toBe(false);
      expect(z.email().safeParse(malo).success, malo).toBe(false);
    }
    for (const bueno of ['sofi.mtz@prueba.mx', 'ana+luma@prueba.mx', 'o_reilly@mail.co.uk', 'ana-b@sub.dominio.com']) {
      expect(correoCompleto(bueno), bueno).toBe(true);
      expect(z.email().safeParse(bueno).success, bueno).toBe(true);
    }
  });
});

describe('Mis datos: los textos del dibujo', () => {
  it('cada dato con su etiqueta, su título y su aviso', () => {
    expect(DATOS.nombre).toEqual({ etiqueta: 'Nombre y apellido', titulo: 'Tu nombre', listo: 'Listo: cambiamos tu nombre.' });
    expect(DATOS.cel.listo).toBe('Listo: cambiamos tu celular.');
    expect(DATOS.cumple.listo).toBe('Listo: cambiamos tu cumpleaños.');
    // El correo: corto en celular y tableta; en computadora, el largo con el correo nuevo (`h-av-cor-*` de la 4c).
    expect(CORREO_LISTO).toBe('Listo: cambiamos tu correo.');
    expect(correoListoPc('sofi.mtz@prueba.mx')).toBe('Listo. Desde ahora entras con sofi.mtz@prueba.mx.');
  });

  it('los mensajes de WhatsApp van con su nombre completo', () => {
    expect(mensajeBorrarCuenta('Sofía Martínez')).toBe('Hola, soy Sofía Martínez. Quiero borrar mi cuenta de LÜMA.');
    expect(mensajeCorreoTomado('Sofía Martínez')).toBe('Hola, soy Sofía Martínez. Quiero cambiar mi correo de LÜMA y me dice que ya tiene una cuenta.');
  });

  it('Tu salud: los textos del dibujo', () => {
    expect(SALUD_TEXTOS).toEqual({
      guardada: 'Listo: guardamos lo de tu salud.',
      borrada: 'Listo: borramos lo de tu salud.',
      borradaPc: 'Borramos tus datos de salud. Tu contacto de emergencia se quedó.',
      noGuardo: 'No pudimos guardar. Inténtalo de nuevo.',
      noBorro: 'No pudimos borrarlos. Inténtalo de nuevo.',
    });
  });
});

describe('la fecha de nacimiento en tres campos', () => {
  it('se parte para llenar la hoja', () => {
    expect(partesDeFecha('1995-03-14')).toEqual({ dia: '14', mes: '03', anio: '1995' });
    expect(partesDeFecha('2000-12-01')).toEqual({ dia: '1', mes: '12', anio: '2000' });
    expect(partesDeFecha(null)).toEqual({ dia: '', mes: '', anio: '' });
  });

  it('se junta al guardar; incompleta va vacía (el servidor contesta)', () => {
    expect(fechaDePartes('4', '05', '1995')).toBe('1995-05-04');
    expect(fechaDePartes('14', '', '1995')).toBe('');
    expect(fechaDePartes('14', '03', '95')).toBe('');
  });
});
