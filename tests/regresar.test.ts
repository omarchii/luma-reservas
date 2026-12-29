import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PILA_MAX, apilar, atrasRecorreVistas, empiezaDeCero, esLaAnterior, hayAnterior, iniciarPila, leerPila, reemplazar, salirDeLaPantalla } from '@/lib/panel/regresar';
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

describe('salir de una pantalla con varias vistas en el historial (Reportes y sus periodos)', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  /** El historial del navegador: `back()` llega después, con su `popstate`; sin nada detrás, no llega. */
  function navegador(rutas: string[]) {
    let i = rutas.length - 1;
    const vio: string[] = []; // lo que ve Next
    // Como el navegador (el `EventTarget` de Node no lo hace): los de `capture` van primero y pueden callar a los demás.
    let antes: ((e: Event) => void)[] = [];
    let alIrse: (() => void)[] = []; // `pagehide`
    const llega = () => {
      let callado = false;
      for (const oye of [...antes]) if (!callado) oye({ stopImmediatePropagation: () => (callado = true) } as unknown as Event);
      if (!callado) vio.push(rutas[i]);
    };
    const ventana = {
      get location() {
        return { pathname: rutas[i].split('?')[0] };
      },
      addEventListener: (cual: string, f: (e?: Event) => void, capture?: boolean) => void (cual === 'pagehide' ? alIrse.push(f) : capture && antes.push(f)),
      removeEventListener: (_: string, f: (e?: Event) => void) => void ([antes, alIrse] = [antes.filter((x) => x !== f), alIrse.filter((x) => x !== f)]),
    } as unknown as Window;
    const mover = () => {
      if (i === 0) return;
      i--;
      llega();
    };
    return { ventana, vio, llega, seVa: () => alIrse.forEach((f) => f()), atras: vi.fn(() => void setTimeout(mover, 5)), donde: () => rutas[i] };
  }
  const CLASES = '/panel/reportes/clases';
  const salir = (n: ReturnType<typeof navegador>) => {
    const [alLlegar, siNoHay] = [vi.fn(), vi.fn()];
    salirDeLaPantalla({ ventana: n.ventana, atras: n.atras, alLlegar, siNoHay });
    vi.runAllTimers();
    return { alLlegar, siNoHay };
  };

  it('pasa de largo por sus vistas y se queda en la primera pantalla distinta, sin enseñar las de en medio', () => {
    const n = navegador(['/panel', '/panel/reportes', CLASES, `${CLASES}?semana=1`, `${CLASES}?mes=2`]);
    const { alLlegar, siNoHay } = salir(n);
    expect(n.donde()).toBe('/panel/reportes');
    expect(n.vio).toEqual(['/panel/reportes']);
    expect(n.atras).toHaveBeenCalledTimes(3);
    expect([alLlegar.mock.calls.length, siNoHay.mock.calls.length]).toEqual([1, 0]);
  });
  it('sin vistas de por medio, un solo paso', () => {
    const n = navegador(['/panel/reportes', CLASES]);
    salir(n);
    expect(n.atras).toHaveBeenCalledTimes(1);
    expect(n.donde()).toBe('/panel/reportes');
  });
  it('si el navegador no traía otra pantalla detrás, avisa una vez y deja de escuchar', () => {
    const n = navegador([CLASES, `${CLASES}?semana=1`]);
    const { alLlegar, siNoHay } = salir(n);
    expect([alLlegar.mock.calls.length, siNoHay.mock.calls.length]).toEqual([0, 1]);
    n.llega();
    expect(n.vio).toEqual([CLASES]);
  });
  it('si la espera se cumple ya en otra pantalla (el `popstate` no se vio), cuenta como llegada: no manda a la portada', () => {
    const rutas = [CLASES];
    const n = navegador(rutas);
    const [alLlegar, siNoHay] = [vi.fn(), vi.fn()];
    salirDeLaPantalla({ ventana: n.ventana, atras: () => void (rutas[0] = '/panel/alumnas'), alLlegar, siNoHay });
    vi.runAllTimers();
    expect([alLlegar.mock.calls.length, siNoHay.mock.calls.length]).toEqual([1, 0]);
  });
  it('si la página se va (`pagehide`), deja de esperar: al volver no manda a la portada', () => {
    const n = navegador([CLASES]);
    const [alLlegar, siNoHay] = [vi.fn(), vi.fn()];
    salirDeLaPantalla({ ventana: n.ventana, atras: n.atras, alLlegar, siNoHay });
    n.seVa();
    vi.runAllTimers();
    expect([alLlegar.mock.calls.length, siNoHay.mock.calls.length]).toEqual([1, 0]);
    n.llega();
    expect(alLlegar).toHaveBeenCalledTimes(1);
  });
  it('solo en las partes de Reportes', () => {
    for (const r of [CLASES, '/panel/reportes/paquetes']) expect(atrasRecorreVistas(r), r).toBe(true);
    for (const r of ['/panel/reportes', '/panel/clases', '/panel/usuarios/1', '/panel/ajustes/textos/terminos', '/panel/avisos']) expect(atrasRecorreVistas(r), r).toBe(false);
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
