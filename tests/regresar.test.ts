import { describe, expect, it } from 'vitest';
import { PILA_MAX, apilar, empiezaDeCero, esLaAnterior, hayAnterior, iniciarPila, leerPila, reemplazar } from '@/lib/panel/regresar';
import { escondidaTras, hastaAbajo } from '@/lib/use-esconder-al-bajar';
import { DISTANCIA, HOJAS, NO_EMPIEZA, ORILLA, esDeslizarParaRegresar } from '@/lib/use-regresar-deslizando';

describe('la pila de rutas', () => {
  it('empieza con la pantalla en la que entras', () => {
    expect(iniciarPila('/panel/estudio')).toEqual(['/panel/estudio']);
    expect(hayAnterior(iniciarPila('/panel/estudio'))).toBe(false);
  });
  it('ir a otra pantalla la apila; regresar a la anterior la saca', () => {
    let p = iniciarPila('/panel');
    p = apilar(p, '/panel/ajustes');
    p = apilar(p, '/panel/estudio');
    expect(p).toEqual(['/panel', '/panel/ajustes', '/panel/estudio']);
    p = apilar(p, '/panel/ajustes');
    expect(p).toEqual(['/panel', '/panel/ajustes']);
    expect(hayAnterior(p)).toBe(true);
  });
  it('la misma pantalla otra vez no apila', () => {
    expect(apilar(['/panel'], '/panel')).toEqual(['/panel']);
  });
  it('un reemplazo cambia la de arriba y no suma: entrar directo y crear algo no deja nada detrás', () => {
    expect(reemplazar(['/panel/ajustes', '/panel/usuarios', '/panel/usuarios/nueva'], '/panel/usuarios/1')).toEqual(['/panel/ajustes', '/panel/usuarios', '/panel/usuarios/1']);
    const p = reemplazar(iniciarPila('/panel/usuarios/nueva'), '/panel/usuarios/1');
    expect(p).toEqual(['/panel/usuarios/1']);
    expect(hayAnterior(p)).toBe(false);
    expect(reemplazar([], '/panel')).toEqual(['/panel']);
  });
  it('un reemplazo por la de donde se vino no la deja dos veces', () => {
    const p = ['/panel/ajustes', '/panel/usuarios', '/panel/usuarios/puestos/nuevo'];
    expect(esLaAnterior(p, '/panel/usuarios')).toBe(true);
    expect(esLaAnterior(p, '/panel/ajustes')).toBe(false);
    expect(esLaAnterior(['/panel/usuarios'], '/panel/usuarios')).toBe(false);
    expect(reemplazar(p, '/panel/usuarios')).toEqual(['/panel/ajustes', '/panel/usuarios']);
  });
  it('no crece sin fin', () => {
    let p = iniciarPila('/panel/0');
    for (let i = 1; i < 100; i++) p = apilar(p, `/panel/${i}`);
    expect(p).toHaveLength(PILA_MAX);
    expect(p.at(-1)).toBe('/panel/99');
  });
  it('lo guardado que no es una lista de rutas se ignora', () => {
    expect(leerPila(null)).toEqual([]);
    expect(leerPila('{')).toEqual([]);
    expect(leerPila('[1,2]')).toEqual([]);
    expect(leerPila('["/panel","/panel/ajustes"]')).toEqual(['/panel', '/panel/ajustes']);
  });
  it('solo el primer montaje del documento hereda la pila, y solo al recargar o con Atrás/Adelante', () => {
    const primera = { primeraDelMontaje: true, primeraDelDocumento: true };
    expect(empiezaDeCero({ ...primera, tipo: 'reload' })).toBe(false);
    expect(empiezaDeCero({ ...primera, tipo: 'back_forward' })).toBe(false);
    for (const tipo of ['navigate', 'prerender', undefined]) expect(empiezaDeCero({ ...primera, tipo }), String(tipo)).toBe(true);
    // Otro montaje del armazón en el mismo documento (volver a entrar tras cerrar sesión): de cero.
    expect(empiezaDeCero({ primeraDelMontaje: true, primeraDelDocumento: false, tipo: 'reload' })).toBe(true);
    // Cambiar de pantalla dentro del montaje: apila.
    expect(empiezaDeCero({ primeraDelMontaje: false, primeraDelDocumento: false, tipo: 'navigate' })).toBe(false);
  });
});

describe('la barra se esconde al bajar', () => {
  it('bajar la esconde; subir la enseña; arriba de todo siempre se ve', () => {
    expect(escondidaTras(100, 140, false)).toBe(true);
    expect(escondidaTras(140, 100, true)).toBe(false);
    expect(escondidaTras(40, 0, true)).toBe(false);
  });
  it('un movimiento chico no la cambia', () => {
    expect(escondidaTras(100, 104, false)).toBe(false);
    expect(escondidaTras(100, 104, true)).toBe(true);
  });
  // 4c, quinta página, grupo 13 (`h-fin-*`): en la alumna, al tocar fondo la barra regresa aunque venga bajando. Sin la
  // opción (el panel), se queda escondida como siempre.
  it('al llegar hasta abajo regresa, solo si se pide (la alumna)', () => {
    expect(escondidaTras(100, 140, false, undefined, true)).toBe(false);
    expect(escondidaTras(100, 104, true, undefined, true)).toBe(false);
    expect(escondidaTras(100, 140, false)).toBe(true);
    expect(escondidaTras(100, 104, true)).toBe(true);
  });
  it('hasta abajo: lo que se ve llega al final de la página (con medio píxel de tolerancia)', () => {
    expect(hastaAbajo(1000, 844, 1844)).toBe(true);
    expect(hastaAbajo(999.5, 844, 1844)).toBe(true);
    expect(hastaAbajo(990, 844, 1844)).toBe(false);
    // Una página que no rueda no está «hasta abajo»: ahí la barra nunca se esconde.
    expect(hastaAbajo(0, 844, 844)).toBe(false);
  });
});

describe('deslizar para regresar (DESIGN_RULES §6)', () => {
  it('desde la orilla izquierda, a la derecha y más de lado que de alto', () => {
    expect(esDeslizarParaRegresar({ x: 10, y: 300 }, { x: 10 + DISTANCIA, y: 310 })).toBe(true);
  });
  it('lejos de la orilla, corto o en diagonal, no', () => {
    expect(esDeslizarParaRegresar({ x: ORILLA + 1, y: 300 }, { x: 200, y: 300 })).toBe(false);
    expect(esDeslizarParaRegresar({ x: 10, y: 300 }, { x: 10 + DISTANCIA - 1, y: 300 })).toBe(false);
    expect(esDeslizarParaRegresar({ x: 10, y: 300 }, { x: 110, y: 380 })).toBe(false);
  });
  it('las confirmaciones cuentan como hoja y los campos no dejan empezar', () => {
    expect(HOJAS.split(',')).toEqual(['[role="dialog"]', '[role="alertdialog"]']);
    for (const s of ['[data-desliza]', 'input', 'textarea', 'select', '[contenteditable]']) expect(NO_EMPIEZA, s).toContain(s);
  });
});
