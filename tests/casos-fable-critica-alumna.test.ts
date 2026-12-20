// tests/casos-fable-critica-alumna.test.ts
import { describe, expect, it } from 'vitest';
import { avisosAlAbrir, type AlAbrir } from '@/lib/alumna/avisos-al-abrir';
import { contactoSchema } from '@/lib/alumna/contacto-emergencia';
import { avisoDeFecha, fechaIso, teclearAnio, teclearDia, type PartesFecha } from '@/lib/alumna/fecha-nacimiento';
import { PASOS_IPHONE, esIPad, installDevice, installLead, instalarCaso } from '@/lib/alumna/instalar';
import { textoRegalo } from '@/lib/alumna/regalo-texto';

/*
 * Casos para romper de la primera crítica de la alumna (T22), los que son lógica sin base ni navegador: el regalo y los
 * avisos el mismo día (6), el agente de usuario (10) y lo que la fecha deja escribir (8). Los de base de datos van en
 * tests/pg/casos-fable-critica-alumna.pg.test.ts.
 */

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// 6. La hoja de cortesía y la de avisos el mismo día
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('6 · el regalo y «¿Te recordamos tus clases?» el mismo día', () => {
  /** La primera vez que la abre instalada, en su celular y sin que se le haya preguntado. */
  const abre = (a: Partial<AlAbrir>): AlAbrir => ({ instalada: true, permiso: 'default', yaPreguntado: false, computadora: false, otraHoja: false, espero: null, hoy: '2026-12-15', ...a });

  it('primero el regalo; ese día los avisos ya no salen aunque cierre el regalo y vuelva a abrir; al día siguiente, sí', () => {
    // Abre con el regalo: los avisos esperan (y la pieza anota el día).
    expect(avisosAlAbrir(abre({ otraHoja: true }))).toBe('esperar');
    // Cierra el regalo y el armazón se vuelve a leer, o cierra la app y la abre otra vez, el mismo día: nada.
    expect(avisosAlAbrir(abre({ otraHoja: false, espero: '2026-12-15' }))).toBe('nada');
    // Otro día: pregunta.
    expect(avisosAlAbrir(abre({ otraHoja: false, espero: '2026-12-15', hoy: '2026-12-16' }))).toBe('preguntar');
  });

  it('si al día siguiente le dan otro regalo, vuelve a esperar: nunca salen las dos hojas en la misma apertura', () => {
    expect(avisosAlAbrir(abre({ otraHoja: true, espero: '2026-12-15', hoy: '2026-12-16' }))).toBe('esperar');
    expect(avisosAlAbrir(abre({ otraHoja: false, espero: '2026-12-16', hoy: '2026-12-16' }))).toBe('nada');
    expect(avisosAlAbrir(abre({ otraHoja: false, espero: '2026-12-16', hoy: '2026-12-17' }))).toBe('preguntar');
  });

  it('el regalo nunca hace que se pregunte de más: ya preguntado, con el permiso contestado, sin instalar o en computadora, nada', () => {
    for (const otraHoja of [true, false]) {
      expect(avisosAlAbrir(abre({ otraHoja, yaPreguntado: true }))).toBe('nada');
      expect(avisosAlAbrir(abre({ otraHoja, permiso: 'granted' }))).toBe('nada');
      expect(avisosAlAbrir(abre({ otraHoja, permiso: 'denied' }))).toBe('nada');
      expect(avisosAlAbrir(abre({ otraHoja, permiso: null }))).toBe('nada');
      expect(avisosAlAbrir(abre({ otraHoja, instalada: false }))).toBe('nada');
      expect(avisosAlAbrir(abre({ otraHoja, computadora: true }))).toBe('nada');
    }
  });

  it('una marca de espera de un día que todavía no llega (el reloj del aparato se movió) no la deja sin la pregunta para siempre', () => {
    // Esperó «mañana» (reloj adelantado) y hoy abre con el reloj bien: no es el mismo día, pregunta.
    expect(avisosAlAbrir(abre({ espero: '2026-12-16', hoy: '2026-12-15' }))).toBe('preguntar');
  });

  it.todo('en la pieza: que el día de la espera se guarde al salir el regalo y se lea en la apertura siguiente (`marcarEsperaAvisos`, `esperoAvisos`); pide navegador (localStorage y dos aperturas)');
});

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// 4 (lo que dice la hoja). El regalo con números raros
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('4 · lo que dice la hoja del regalo', () => {
  it('dos regalos de una clase: el título y el número en plural, cada renglón en singular', () => {
    const t = textoRegalo([
      { saleId: 'a', clases: 1, vence: '2027-01-14' },
      { saleId: 'b', clases: 1, vence: '2027-02-01' },
    ]);
    expect(t).toMatchObject({ n: 2, unidad: 'clases', titulo: 'Te regalamos clases.', nombre: 'Te regalamos 2 clases', lead: 'Ya están en tu cuenta.', vence: null });
    expect(t.filas).toEqual([
      { id: 'a', que: '1 clase', vence: 'Vence el 14 de enero' },
      { id: 'b', que: '1 clase', vence: 'Vence el 1 de febrero' },
    ]);
  });

  it('veinte regalos (el tope de una hoja): suma todos y trae un renglón por cada uno', () => {
    const t = textoRegalo(Array.from({ length: 20 }, (_, i) => ({ saleId: `v${i}`, clases: 12, vence: '2027-01-14' })));
    expect(t.n).toBe(240);
    expect(t.filas).toHaveLength(20);
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// 8. La fecha, lo que la pantalla deja escribir
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('8 · la fecha en tres campos: lo que no existe no pasa', () => {
  const HOY = '2026-12-15';
  const existe = (a: number, m: number, d: number) => {
    const f = new Date(Date.UTC(a, m - 1, d));
    return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
  };

  it('todos los días de 1900 a 2026: avisa si el día no existe o todavía no llega, y solo entonces', () => {
    const distintas: string[] = [];
    for (let a = 1900; a <= 2026; a++) {
      for (let m = 1; m <= 12; m++) {
        for (let d = 1; d <= 31; d++) {
          const p: PartesFecha = { dia: String(d), mes: m, mesTexto: '', anio: String(a) };
          const iso = fechaIso(p);
          const buena = existe(a, m, d) && iso <= HOY;
          if ((avisoDeFecha(p, HOY) === null) !== buena) distintas.push(iso);
        }
      }
    }
    expect(distintas).toEqual([]);
  });

  it('29 de febrero: se puede escribir sin año; con el año de un no bisiesto ya no entra, y 1900 no es bisiesto', () => {
    expect(teclearDia('29', 2, '')).toMatchObject({ valor: '29', acepta: true });
    expect(teclearDia('29', 2, '2024')).toMatchObject({ valor: '29', acepta: true });
    expect(teclearDia('29', 2, '2000')).toMatchObject({ valor: '29', acepta: true });
    expect(teclearDia('29', 2, '2023')).toMatchObject({ valor: '2', acepta: false });
    expect(teclearDia('29', 2, '1900')).toMatchObject({ valor: '2', acepta: false });
    // Escribió 29 de febrero y después el año: lo dice bajo el día.
    expect(avisoDeFecha({ dia: '29', mes: 2, mesTexto: 'Febrero', anio: '2023' }, HOY)).toEqual({ campo: 'dia', texto: 'Febrero de 2023 tiene 28 días.' });
    expect(avisoDeFecha({ dia: '29', mes: 2, mesTexto: 'Febrero', anio: '1900' }, HOY)).toEqual({ campo: 'dia', texto: 'Febrero de 1900 tiene 28 días.' });
    expect(avisoDeFecha({ dia: '29', mes: 2, mesTexto: 'Febrero', anio: '2024' }, HOY)).toBeNull();
  });

  it('31 en un mes de 30 no entra; y si el mes se escoge después, lo dice', () => {
    for (const mes of [4, 6, 9, 11]) {
      expect(teclearDia('31', mes, '')).toMatchObject({ valor: '3', acepta: false });
      expect(avisoDeFecha({ dia: '31', mes, mesTexto: '', anio: '' }, HOY)?.campo).toBe('dia');
    }
  });

  it('1899 y un año del futuro no se pueden escribir, ni pegándolos', () => {
    expect(teclearAnio('1899', 2026)).toMatchObject({ valor: '1', acepta: false, completo: false });
    expect(teclearAnio('2027', 2026)).toMatchObject({ valor: '202', acepta: false, completo: false });
    expect(teclearAnio('9999', 2026)).toMatchObject({ valor: '', acepta: false, completo: false });
    expect(teclearAnio('1900', 2026)).toMatchObject({ valor: '1900', acepta: true, completo: true });
    expect(teclearAnio('2026', 2026)).toMatchObject({ valor: '2026', acepta: true, completo: true });
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// 9. El contacto: nombre y celular van juntos
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('9 · el contacto de emergencia: un nombre que no se ve no es un nombre', () => {
  const primerError = (raw: unknown) => {
    const r = contactoSchema.safeParse(raw);
    return r.success ? 'pasó' : `${r.error.issues[0].path.join('.')}: ${r.error.issues[0].message}`;
  };

  it('con espacios en lugar del nombre: «Escribe su nombre.»', () => {
    expect(primerError({ emergencyName: '   ', emergencyPhone: '998 301 7722' })).toBe('emergencyName: Escribe su nombre.');
    expect(primerError({ emergencyName: '\t\n', emergencyPhone: '998 301 7722' })).toBe('emergencyName: Escribe su nombre.');
  });

  // HALLAZGO (T12, `contactoSchema` y `faltaAlContacto`): «nombre y celular van juntos» se revisa con `trim()`, que no quita
  // los espacios de ancho cero. Un nombre de puro ancho cero (lo que deja un copiar y pegar, o mandado directo a la acción)
  // pasa como nombre: queda guardado un celular sin nombre a la vista, justo lo que el usuario pidió que no se guardara
  // (2026-12-16). `sinTextoVisible` (src/lib/validation.ts) ya existe para esto y lo usa la nota del equipo.
  it('HALLAZGO · con espacios de ancho cero en lugar del nombre: también «Escribe su nombre.»', () => {
    expect(primerError({ emergencyName: '\u200B\u200B\u2060', emergencyPhone: '998 301 7722' })).toBe('emergencyName: Escribe su nombre.');
  });

  it('invisibles sin celular: los dos quedan vacíos y se guardan como \'\'',() => {
    const r = contactoSchema.safeParse({ emergencyName: '\u200B\u2060', emergencyPhone: '' });
    expect(r.success).toBe(true);
    expect(r.success && r.data).toEqual({ emergencyName: '', emergencyPhone: '' });
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// 10. El agente de usuario
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('10 · el agente de usuario: los pasos que el dibujo da a cada uno', () => {
  const safariDeEscritorio = (version: string) => `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${version} Safari/605.1.15`;
  const safariDeIphone = (version: string) => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${version} Mobile/15E148 Safari/604.1`;
  /** El de un iPad chico (o con «sitio para móviles»): dice «iPad». */
  const safariDeIpadMovil = 'Mozilla/5.0 (iPad; CPU OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1';
  /** Chrome de iPhone y el de iPad con «sitio de escritorio» (se anuncia como Mac y lleva «CriOS»). */
  const CHROME_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.7499.92 Mobile/15E148 Safari/604.1';
  const CHROME_IPAD_ESCRITORIO = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.7499.92 Version/18.7 Safari/605.1.15';

  it('un iPad con Safari de escritorio: sus pasos (Compartir arriba a la derecha, 4 toques), con cualquier versión de Safari', () => {
    for (const version of ['17.6', '18.7', '22.0', '26.1', '27.2', '28.0']) {
      const ua = safariDeEscritorio(version);
      expect(esIPad(ua, 5), version).toBe(true);
      expect(instalarCaso(ua, false, 5), version).toBe('ipad');
      // La hoja de Reserva hecha no está dibujada en iPad: no se ofrece.
      expect(installDevice(ua, false), version).toBeNull();
    }
    expect(instalarCaso(safariDeIpadMovil, false, 5)).toBe('ipad');
    expect(PASOS_IPHONE.ipad[0]).toMatchObject({ donde: 'Arriba, a la derecha' });
    expect(installLead('ipad')).toBe('En iPad · 4 toques');
  });

  it('el mismo agente sin toque es una Mac (y en el servidor, donde el toque no se sabe): el código para el celular', () => {
    expect(instalarCaso(safariDeEscritorio('18.7'), false, 0)).toBe('computadora');
    expect(instalarCaso(safariDeEscritorio('18.7'), false)).toBe('computadora');
    // Un trackpad o una pantalla con un solo punto de toque no lo vuelve iPad.
    expect(instalarCaso(safariDeEscritorio('18.7'), false, 1)).toBe('computadora');
  });

  it('Chrome en iOS, en iPhone y en iPad (también con «sitio de escritorio»): primero Safari, y la hoja no se ofrece', () => {
    expect(instalarCaso(CHROME_IPHONE, false, 5)).toBe('otra-app');
    expect(installDevice(CHROME_IPHONE, false)).toBeNull();
    expect(instalarCaso(CHROME_IPAD_ESCRITORIO, false, 5)).toBe('otra-app');
    expect(installDevice(CHROME_IPAD_ESCRITORIO, false)).toBeNull();
    // Ya instalada, ninguno ofrece nada.
    expect(instalarCaso(CHROME_IPHONE, true, 5)).toBe('ya');
    expect(instalarCaso(safariDeEscritorio('18.7'), true, 5)).toBe('ya');
  });

  it('un iOS que no existe todavía (Safari 28, 30, 99): los pasos del más nuevo que se conoce (27), no un caso sin pasos', () => {
    for (const version of ['28.0', '30.1', '99.0', '100.0']) {
      expect(installDevice(safariDeIphone(version), false), version).toBe('ios27');
      expect(instalarCaso(safariDeIphone(version), false, 5), version).toBe('ios27');
    }
    expect(installLead('ios27')).toBe('En iPhone · 5 toques');
    // Los de en medio, que Safari no tuvo: los generales («Busca Compartir»).
    for (const version of ['19.0', '22.3', '25.9']) expect(installDevice(safariDeIphone(version), false), version).toBe('ios');
    // Y una versión que no es un número deja de ser Safari: primero Safari.
    expect(instalarCaso(safariDeIphone('beta'), false, 5)).toBe('otra-app');
  });

  it('un iPhone con «sitio de escritorio» en Safari se anuncia como Mac con toque: recibe los pasos de iPad (no hay cómo distinguirlo por el agente)', () => {
    // El agente es idéntico al de un iPad: lo que se sabe del aparato no alcanza. Se deja escrito lo que pasa hoy.
    expect(instalarCaso(safariDeEscritorio('27.2'), false, 5)).toBe('ipad');
  });
});
