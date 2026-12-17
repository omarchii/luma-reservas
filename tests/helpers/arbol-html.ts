/*
 * El HTML de `renderToStaticMarkup` como árbol, para ver a qué agarra un selector de hijos directos (`[&>div>p>span]`) sin
 * navegador. Solo lo que React escribe: etiquetas bien cerradas, `<x/>` y las vacías de HTML.
 */
export type Nodo = { tag: string; clases: string[]; hijos: Nodo[]; texto: string };

const VACIAS = new Set(['area', 'br', 'col', 'hr', 'img', 'input', 'link', 'meta', 'source', 'wbr']);
const sinEscape = (s: string) => s.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#x27;', "'").replaceAll('&amp;', '&');

export function arbol(html: string): Nodo {
  const raiz: Nodo = { tag: '', clases: [], hijos: [], texto: '' };
  const pila = [raiz];
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>|([^<]+)/g)) {
    const [, cierra, tag, attrs, sola, texto] = m;
    if (texto !== undefined) {
      for (const n of pila) n.texto += sinEscape(texto);
    } else if (cierra) pila.pop();
    else {
      const clase = /\bclass="([^"]*)"/.exec(attrs)?.[1];
      const nodo: Nodo = { tag, clases: clase ? sinEscape(clase).split(/\s+/) : [], hijos: [], texto: '' };
      pila.at(-1)!.hijos.push(nodo);
      if (!sola && !VACIAS.has(tag)) pila.push(nodo);
    }
  }
  return raiz;
}

/** Todos los nodos, en orden. */
export function todos(n: Nodo): Nodo[] {
  return n.hijos.flatMap((h) => [h, ...todos(h)]);
}

/** Lo que agarra `[&>a>b>…]` desde cada nodo con la clase `clase`: el texto de cada uno. */
export function agarra(raiz: Nodo, clase: string, cadena: string[]): string[] {
  return todos(raiz)
    .filter((n) => n.clases.includes(clase))
    .flatMap((n) => cadena.reduce<Nodo[]>((de, tag) => de.flatMap((x) => x.hijos.filter((h) => h.tag === tag)), [n]))
    .map((n) => n.texto);
}
