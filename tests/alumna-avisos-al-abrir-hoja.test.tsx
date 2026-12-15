import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ActionResult } from '@/lib/action-result';

// «¿Te recordamos tus clases?» al abrir desde el inicio (C10, `l-avs`): la hoja y lo que hace el armazón al abrir. El portal
// no se pinta en el servidor: cada parte del diálogo es una etiqueta simple, en su mismo orden; la ✕ (`Dialog.Close`) es un
// `button`, como el de Base UI (lo comprueba el último caso con el de verdad).
vi.mock('@base-ui/react/dialog', () => {
  const Parte = (Tag: 'div' | 'h2' | 'p' | 'button') =>
    function Parte({ className, children, 'aria-label': label }: { className?: string; children?: ReactNode; 'aria-label'?: string }) {
      return (
        <Tag className={className} aria-label={label}>
          {children}
        </Tag>
      );
    };
  const Pasa = ({ children }: { children?: ReactNode }) => <>{children}</>;
  return { Dialog: { Root: Pasa, Portal: Pasa, Backdrop: () => null, Popup: Parte('div'), Title: Parte('h2'), Description: Parte('p'), Close: Parte('button') } };
});
vi.mock('server-only', () => ({}));
vi.mock('@/components/kit/use-sheet-drag', () => ({ useSheetDrag: () => ({ dragging: false, style: undefined, handle: {}, reset: () => undefined }) }));
vi.mock('@/app/alumna/_acciones/avisos', () => ({ avisosAlAbrirAction: vi.fn(), pushKeyAction: vi.fn(), saveDeviceAction: vi.fn(), removeDeviceAction: vi.fn() }));

const { HojaAvisosAlAbrir, alAbrir } = await import('@/components/alumna/avisos/avisos-al-abrir');

type Datos = { horas: number; ejemplo: string; icono: string };
const DATOS: Datos = { horas: 3, ejemplo: 'Tu clase es hoy a las 6:00 PM. Reformer 3.', icono: '/i.png' };

/** Un árbol mínimo del marcado estático: cada etiqueta con sus atributos, su padre y sus hijos. */
type Nodo = { tag: string; attrs: Record<string, string>; padre: Nodo | null; hijos: Nodo[] };
const desescapa = (v: string) => v.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
function arbol(html: string): Nodo {
  const raiz: Nodo = { tag: '#raiz', attrs: {}, padre: null, hijos: [] };
  let actual = raiz;
  for (const m of html.matchAll(/<(\/?)([a-zA-Z0-9]+)((?:\s+[^\s=>/]+(?:="[^"]*")?)*)\s*(\/?)>/g)) {
    const [, cierra, tag, resto, sola] = m;
    if (cierra) {
      actual = actual.padre ?? raiz;
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const a of resto.matchAll(/([^\s=]+)(?:="([^"]*)")?/g)) attrs[a[1]] = desescapa(a[2] ?? '');
    const nodo: Nodo = { tag, attrs, padre: actual, hijos: [] };
    actual.hijos.push(nodo);
    if (!sola && !['img', 'br', 'input', 'meta', 'link'].includes(tag)) actual = nodo;
  }
  return raiz;
}
const busca = (n: Nodo, f: (n: Nodo) => boolean): Nodo | null => (f(n) ? n : n.hijos.reduce<Nodo | null>((r, h) => r ?? busca(h, f), null));
const clases = (n: Nodo | null) => (n?.attrs.class ?? '').split(/\s+/);

const pinta = (pidiendo: boolean) => arbol(renderToStaticMarkup(<HojaAvisosAlAbrir datos={DATOS} open pidiendo={pidiendo} onClose={() => {}} onSi={() => {}} />));
const equis = (raiz: Nodo) => busca(raiz, (n) => n.tag === 'button' && n.attrs['aria-label'] === 'Cerrar');

describe('la hoja «¿Te recordamos tus clases?»', () => {
  it('al abrir, con ✕ a la vista y la campana en «Sí, avísame»', () => {
    const raiz = pinta(false);
    const x = equis(raiz);
    expect(x).not.toBeNull();
    expect(clases(x!.padre)).not.toContain('[&>button]:invisible');
    const boton = busca(raiz, (n) => n.tag === 'button' && n.attrs['aria-busy'] === undefined && n.attrs['aria-label'] === undefined);
    expect(busca(boton!, (n) => clases(n).includes('lucide-bell'))).not.toBeNull();
  });

  it('mientras el iPhone pregunta, la ✕ sigue en su renglón, hija directa de él, sin verse ni tocarse: su hueco se guarda', () => {
    const raiz = pinta(true);
    const x = equis(raiz);
    // Sigue puesta: guarda su lugar y el título no cambia de ancho.
    expect(x).not.toBeNull();
    // El renglón que la esconde es su padre directo: `[&>button]` solo alcanza a los hijos directos (si `ASheetHeader` la
    // envuelve en otra etiqueta, esto falla y la ✕ quedaría a la vista).
    const renglon = x!.padre!;
    expect(clases(renglon)).toEqual(expect.arrayContaining(['[&>button]:invisible', '[&>button]:pointer-events-none']));
    // Es el renglón de la cabeza: el mismo que trae el título.
    expect(busca(renglon, (n) => n.tag === 'h2')).not.toBeNull();
    // Ningún otro botón del renglón se esconde: la ✕ es su único `button` directo.
    expect(renglon.hijos.filter((h) => h.tag === 'button')).toEqual([x]);
    // «Sí, avísame» ocupado, con el círculo que gira y sin la campana.
    const ocupado = busca(raiz, (n) => n.tag === 'button' && n.attrs['aria-busy'] === 'true');
    expect(ocupado).not.toBeNull();
    expect(busca(ocupado!, (n) => clases(n).includes('lucide-bell'))).toBeNull();
  });

  it('la ✕ de Base UI (`Dialog.Close`) es un `button`, como en la imitación de arriba', async () => {
    const { Dialog } = await vi.importActual<typeof import('@base-ui/react/dialog')>('@base-ui/react/dialog');
    const html = renderToStaticMarkup(
      <Dialog.Root open>
        <Dialog.Close aria-label="Cerrar">x</Dialog.Close>
      </Dialog.Root>,
    );
    expect(html).toMatch(/^<button\b[^>]*aria-label="Cerrar"/);
  });
});

/** Una acción que se contesta cuando la prueba quiere. */
function accion() {
  const pendientes: ((r: ActionResult<Datos>) => void)[] = [];
  const pedir = vi.fn(() => new Promise<ActionResult<Datos>>((res) => pendientes.push(res)));
  const contesta = async (i: number) => {
    pendientes[i]({ ok: true, data: DATOS });
    await new Promise((r) => setTimeout(r, 0));
  };
  return { pedir, contesta };
}

describe('al abrir: la hoja sale aunque el efecto vuelva a correr con la acción pendiente', () => {
  const corre = (salio: { current: boolean }, pedir: () => Promise<ActionResult<Datos>>, salir: (d: Datos) => void, que: 'preguntar' | 'esperar' | 'nada' = 'preguntar', esperar = () => {}) =>
    alAbrir({ salio, decidir: () => que, esperar, pedir, salir });

  it('Strict Mode (monta, limpia y vuelve a montar antes de que conteste): sale una vez, con la segunda respuesta', async () => {
    const salio = { current: false };
    const { pedir, contesta } = accion();
    const salir = vi.fn();
    const limpia = corre(salio, pedir, salir);
    limpia?.();
    corre(salio, pedir, salir);
    expect(pedir).toHaveBeenCalledTimes(2);
    await contesta(0);
    expect(salir).not.toHaveBeenCalled();
    await contesta(1);
    expect(salir).toHaveBeenCalledTimes(1);
    expect(salio.current).toBe(true);
  });

  it('si se limpia sin volver a correr, no sale y queda libre para la siguiente corrida', async () => {
    const salio = { current: false };
    const { pedir, contesta } = accion();
    const salir = vi.fn();
    corre(salio, pedir, salir)?.();
    await contesta(0);
    expect(salir).not.toHaveBeenCalled();
    expect(salio.current).toBe(false);
  });

  it('ya salida, no vuelve a pedir; si dos corridas contestan, sale una sola vez', async () => {
    const salio = { current: false };
    const { pedir, contesta } = accion();
    const salir = vi.fn();
    corre(salio, pedir, salir);
    corre(salio, pedir, salir);
    await contesta(0);
    await contesta(1);
    expect(salir).toHaveBeenCalledTimes(1);
    corre(salio, pedir, salir);
    expect(pedir).toHaveBeenCalledTimes(2);
  });

  it('con otra hoja, espera sin pedir nada; sin nada que hacer, tampoco pide', () => {
    const { pedir } = accion();
    const esperar = vi.fn();
    corre({ current: false }, pedir, vi.fn(), 'esperar', esperar);
    corre({ current: false }, pedir, vi.fn(), 'nada', esperar);
    expect(esperar).toHaveBeenCalledTimes(1);
    expect(pedir).not.toHaveBeenCalled();
  });
});
