import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * El campo del nombre de un paquete cuando el teclado compone la letra (Android, los acentos de Mac) y al soltar texto
 * arrastrado (3c, F6, segunda revisión). Sin DOM (Vitest corre en node): la hoja se monta con los ganchos en chico y el campo
 * es un objeto que se porta como el del navegador: avisa a React solo si el valor es otro del que React ya conocía.
 */
vi.mock('react', async (o) => ({ ...(await o<typeof import('react')>()), ...(await import('./helpers/ganchos')).ganchos, useId: () => 'id' }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock('@/lib/use-ventana', () => ({ useVentana: () => true }));
vi.mock('@/app/panel/ajustes/actions', () => ({ crearPaqueteAction: vi.fn(), cambiarPaqueteAction: vi.fn(), ponerALaVentaAction: vi.fn(), eliminarPaqueteAction: vi.fn(), paquetesAction: vi.fn() }));

import { HojaPaquete } from '@/app/panel/ajustes/paquetes/hoja-paquete';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { buscar, montar, type Elemento } from './helpers/ganchos';

type Campo = { value: string; selectionStart: number; selectionEnd: number; setSelectionRange: (a: number, b: number) => void };
type Evento = { target: Campo; currentTarget: Campo; nativeEvent: { isComposing: boolean } };
type Avisa = ((e: Evento) => void) | undefined;

function abrir() {
  const m = montar(() => {
    const hoja = HojaPaquete({ paquete: null, recomendadoId: null, conTerminos: false, open: true, onOpenChange: () => {} });
    const campo = buscar(hoja, (e) => e.props.id === 'paq-nombre')!;
    return [hoja, (campo.type as (p: Elemento['props']) => unknown)(campo.props)];
  });
  const input = () => buscar(m.arbol, (e) => e.type === Input && e.props.id === 'paq-nombre')!.props;
  let valor = '';
  let conocido = '';
  let recortes = 0;
  const campo: Campo = {
    get value() {
      return valor;
    },
    // Lo que escribe el código también lo ve React: no vuelve a avisar por eso.
    set value(v) {
      recortes++;
      valor = conocido = v;
    },
    selectionStart: 0,
    selectionEnd: 0,
    setSelectionRange(a, b) {
      this.selectionStart = a;
      this.selectionEnd = b;
    },
  };
  const evento = (isComposing: boolean): Evento => ({ target: campo, currentTarget: campo, nativeEvent: { isComposing } });
  const pinta = () => new Promise<void>((r) => setTimeout(r));
  return {
    campo,
    recortes: () => recortes,
    /** El navegador cambia el campo y manda `input`. `sel`: lo que deja seleccionado (sin él, el cursor al final). */
    async input(nuevo: string, { compone = false, sel = [nuevo.length, nuevo.length] }: { compone?: boolean; sel?: [number, number] } = {}) {
      valor = nuevo;
      [campo.selectionStart, campo.selectionEnd] = sel;
      if (valor !== conocido) {
        conocido = valor;
        (input().onChange as Avisa)?.(evento(compone));
      }
      await pinta();
    },
    async acaba() {
      (input().onCompositionEnd as Avisa)?.(evento(false));
      await pinta();
    },
    async precio(v: string) {
      const e = buscar(m.arbol, (x) => x.props.id === 'paq-precio')!;
      (e.props.onCambia as (v: string) => void)(v);
      await pinta();
    },
    valorPintado: () => input().value,
    contador: () => (buscar(m.arbol, (e) => e.props.id === 'paq-nombre-letras')?.props.children ?? null) as string | null,
    boton: () => {
      const b = buscar(m.arbol, (e) => e.type === Button)!.props;
      return { texto: b.children, apagado: !!b.disabled };
    },
  };
}
const a = (n: number) => 'a'.repeat(n);

describe('Paquetes: el nombre mientras el teclado compone', () => {
  let h: ReturnType<typeof abrir>;
  beforeEach(async () => {
    h = abrir();
    await h.precio('$1,700');
    await h.input(`${a(24)} mayo`); // 29
  });

  it('no recorta a media palabra: el contador y el botón dicen lo que hay', async () => {
    await h.input(`${a(24)} mayo ju`, { compone: true });
    expect(h.campo.value).toBe(`${a(24)} mayo ju`);
    expect(h.valorPintado()).toBe(`${a(24)} mayo ju`);
    expect(h.recortes()).toBe(0);
    expect(h.contador()).toBe('32 de 30');
    expect(h.boton()).toEqual({ texto: 'Acorta el nombre', apagado: true });
  });

  it('al terminar recorta una sola vez, sin otro `input` (Chrome)', async () => {
    await h.input(`${a(24)} mayoj`, { compone: true });
    await h.input(`${a(24)} mayoju`, { compone: true });
    await h.input(`${a(24)} mayojun`, { compone: true });
    await h.acaba();
    expect(h.campo.value).toBe(`${a(24)} mayoj`);
    expect(h.campo.selectionStart).toBe(30);
    expect(h.valorPintado()).toBe(`${a(24)} mayoj`);
    expect(h.recortes()).toBe(1);
    expect(h.contador()).toBe('30 de 30');
    expect(h.boton()).toEqual({ texto: `Guardar ${a(24)} mayoj`, apagado: false });
  });

  it('con otro `input` después de terminar (Firefox) no recorta otra vez', async () => {
    await h.input(`${a(24)} mayojun`, { compone: true });
    await h.acaba();
    await h.input(h.campo.value);
    expect(h.valorPintado()).toBe(`${a(24)} mayoj`);
    expect(h.recortes()).toBe(1);
    // Lo siguiente se escribe normal: ya no queda nada de lo que se compuso.
    await h.input(`${a(24)} mayojx`);
    expect(h.valorPintado()).toBe(`${a(24)} mayoj`);
    expect(h.recortes()).toBe(2);
  });

  it('con el último `input` ya sin componer, antes de terminar (Safari), tampoco', async () => {
    await h.input(`${a(24)} mayojun`, { compone: true });
    await h.input(`${a(24)} mayojuni`);
    await h.acaba();
    expect(h.valorPintado()).toBe(`${a(24)} mayoj`);
    expect(h.recortes()).toBe(1);
  });

  it('en medio, quita de lo que se compuso y no del final', async () => {
    await h.input(`xyz${a(24)} mayo`, { compone: true, sel: [3, 3] });
    await h.acaba();
    expect(h.valorPintado()).toBe(`x${a(24)} mayo`);
    expect(h.campo.selectionStart).toBe(1);
  });

  it('un acento que cabe no se toca', async () => {
    await h.input(`${a(24)} mayo\u00b4`, { compone: true });
    await h.input(`${a(24)} mayo\u00e9`, { compone: true });
    await h.acaba();
    expect(h.valorPintado()).toBe(`${a(24)} mayo\u00e9`);
    expect(h.recortes()).toBe(0);
  });
});

describe('Paquetes: el nombre al soltar texto arrastrado', () => {
  it('lo soltado queda seleccionado: se quita de lo soltado y no de lo que ya estaba', async () => {
    const h = abrir();
    await h.input('Promo de mayo');
    await h.input(`Promo${'x'.repeat(40)} de mayo`, { sel: [5, 45] });
    expect(h.valorPintado()).toBe(`Promo${'x'.repeat(17)} de mayo`);
    expect([h.campo.selectionStart, h.campo.selectionEnd]).toEqual([22, 22]);
  });
});
