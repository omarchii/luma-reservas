# Base compartida, pasos 1 y 2: plan de implementación

> **Para quien lo ejecute:** SUB-SKILL REQUERIDO: usa superpowers:subagent-driven-development (recomendado) o superpowers:executing-plans para ejecutarlo tarea por tarea. Los pasos usan casillas (`- [ ]`).

**Objetivo:** juntar la lógica sin estilo que la app de la alumna y el panel tienen repetida, y subir los valores de la alumna a `globals.css` en capas, **sin que cambie nada de lo que se ve**: las capturas de la alumna y del panel deben salir iguales, píxel por píxel.

**Arquitectura:** dos grupos de commits chicos sobre `reservas-base` (que sale de `reservas-2`). Paso 1 (tareas 1 a 7): la lógica repetida pasa a funciones puras con prueba (Vitest) y a ganchos (`use…`) que usan las dos caras; cada pieza conserva su piel. Paso 2 (tareas 8 a 11): los valores de la alumna (`--a-*`) suben a `:root` en `globals.css` con nombres neutros y se exponen en `@theme`; `alumna.css` los toma por alias; el borde-anillo y el velo del panel se vuelven tokens con nombre. La red es la de la tarea 0: capturas del panel (390, 1024, 1280 y 1440) y de la alumna (los anchos que ya sacan sus pruebas: 390, 1280 y 1440, y más en tres-puntos), en el contenedor a una hora fija y comparadas con `pnpm capturas:comparar` en modo estricto.

**Herramientas:** Next.js 16, React 19, Tailwind 4 (`@theme inline`), Base UI, Vitest (entorno `node`, sin librería de componentes), Playwright, pixelmatch.

**Fuentes:** `luma\research\revisiones\inventario-base-compartida-2026-12-06.md` (§8 y §9) y las decisiones del usuario en `luma\research\revisiones\decisiones-base-compartida-2026-12-07.md`. Lo que pesa aquí: la «letra grande» del panel se conserva, así que lo nuevo con medida va en `rem` y la alumna sigue en px (pregunta 4); la curva común es la de la alumna; en el paso 2 hay un solo nombre, `--e-ui`, que en cada cara vale la suya (5, confirmado tras la revisión); `text-muted-ink` no se toca hasta el paso 3 (10); el rojo de «no tiene vuelta» (`#a23b2d`) entra como token sin usarse (3); esconder la barra al bajar (12) va en el paso 3, no aquí.

---

## Reglas para todas las tareas

- **Worktree:** `C:\Users\OMARCHI\Documents\Developer\luma\.worktrees\r-base`, rama `reservas-base`. Rutas absolutas; sin `cd` a otra carpeta.
- **Comandos:** el Node global es 22.12 y no se cambia. Todo comando de `pnpm` va como `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm <…>` (abajo se abrevia `P <…>`).
- **Puerto de navegador:** `E2E_PORT=3109` (es de esta sesión; no lo compartas).
- **Nada cambia a la vista.** Si una comparación da una captura distinta, la tarea no está terminada: se busca la causa y se corrige el código, no la captura. Solo se acepta una diferencia si el usuario la aprueba.
- **Commits** en español, uno por tarea; ningún commit lleva a Claude como coautor ni la palabra en el mensaje. Después de cada commit, `git log --format=%B -1 | grep -ci claude` da 0; antes de unir o subir, lo mismo sobre todo el log de la rama (`git log reservas-2..HEAD --format=%B | grep -ci claude`).
- **No se une a `reservas-2` ni se sube nada** sin el OK del usuario.

### La red: cómo se comprueba que nada cambió

**Por qué así (medido el 2026-12-07 en `e2a3bb7` y `278dabf`):** el panel sale igual en dos corridas (72 de 72, comparador estricto). La alumna **no**: en dos corridas seguidas, separadas por 17 minutos, 138 de 481 capturas salieron distintas, porque los datos de prueba se arman desde la hora real (`scripts/e2e-prepare.ts:85`: clases a ahora + 2 h, ofertas que vencen a los 27.5 min, la semana desde hoy) y sus capturas no fijan el reloj ni las animaciones. Por eso la red corre **en el contenedor de `test:e2e:hora` a una hora fija** (`RED_HORA="2026-12-09 11:00"`, un miércoles): la base y el «después» ven el mismo reloj, y la base se saca **una sola vez** en la tarea 0. El comparador es estricto (`threshold 0` con bordes suavizados): un cambio de `#a3362a` a `#a23b2d` sí cuenta.

Se usa al final de cada tarea, según lo que tocó (lo dice cada tarea). `pnpm red` (lo crea la tarea 0) corre la red pedida en el contenedor y la compara con `fidelidad/base`:

- **Red del panel:** `P red panel`. Esperado: `… iguales: 72.` (o el número de la base) y salida 0.
- **Red de la alumna:** `P red alumna`. Esperado: todas iguales, menos las de `tests/e2e/capturas-inestables.txt` (cada una con su motivo; se revisan a mano), y salida 0.
- Si una captura sale distinta, abre `fidelidad/despues-diff/<…>-diff.png`: lo rojo es lo que cambió.
- Si una prueba de capturas falla al entrar (código, límite de 5 entradas por minuto), se vuelve a correr una vez; si falla otra vez, es un fallo de verdad.

---

## Mapa de archivos

| Archivo | Qué hace | Tarea |
|---|---|---|
| `src/components/kit/sheet-drag.ts` | + `SheetDrag`, `sheetDragStyle` (puras) | 1 |
| `src/components/kit/use-sheet-drag.ts` (nuevo) | gancho del arrastre de la hoja, común | 1 |
| `src/components/kit/sheet.tsx`, `src/components/alumna/sheet.tsx` | usan el gancho; su piel no cambia | 1 |
| `src/lib/phone-caret.ts` (nuevo) | dónde queda el cursor y qué hacer al escribir (puras) | 2 |
| `src/components/use-phone-input.ts` (nuevo) | gancho del campo de teléfono, común | 2 |
| `src/components/phone-field.tsx`, `src/components/alumna/phone-field.tsx` | usan el gancho | 2 |
| `src/lib/rutas.ts` (nuevo) | `bajoRuta` (pura) | 3 |
| `src/components/shell/nav-items.ts`, `src/lib/alumna/menu.ts` | `isActive` e `isCurrent` la usan | 3 |
| `src/lib/breakpoints.ts` | + `REDUCED_MOTION_MQ`, `isDesktop()`, `prefersReducedMotion()` | 4 |
| `src/lib/use-desktop.ts` (nuevo, movido) | `useDesktop` común; el de `components/alumna` reexporta | 4 |
| 9 archivos con `matchMedia` en línea | usan lo de `breakpoints.ts` | 4 |
| `src/lib/aria-campo.ts` (nuevo) | `describedBy` (pura) | 5 |
| `text-field.tsx`, `limited-field.tsx`, `phone-field.tsx` (dos), `alumna/field.tsx` | la usan | 5 |
| `src/components/kit/skeleton.tsx` | se borra (nadie la usa) | 6 |
| `src/app/alumna/alumna.css` | se quita la segunda `@keyframes a-late` | 6 |
| `src/components/alumna/cerrar-circulo.ts` (nuevo) | clase de la ✕ en círculo carbón | 7 |
| `cabecera.tsx`, `mis-clases/cancelar.tsx`, `mis-clases/quitar-pausa.tsx`, `modal.tsx`, `alumna/sheet.tsx` | la usan | 7 |
| `src/app/globals.css` | capas de tokens (`:root` y `@theme inline`) | 8, 9, 10 |
| `src/app/alumna/alumna.css` | `--a-*` como alias; `--bottom-h` toma `--a-bottom` | 8, 11 |
| `tests/tokens.test.ts` | prueba de las capas | 8, 9, 10 |
| 16 archivos con `shadow-[0_0_0_1px_var(--line)]` | pasan a `shadow-line-ring` | 9 |
| `kit/sheet.tsx`, `kit/confirm-dialog.tsx`, `shell/command-palette.tsx` | velo con token `bg-scrim` | 10 |

**Fuera de este plan, a propósito:**
- **El temporizador común de los avisos** (`undo-toast.ts`, `ui/sonner.tsx`, `alumna/aviso-listo.tsx`): no es la misma lógica. El de sonner revisa el foco en el siguiente turno; el de `AvisoListo` sigue en pausa si la ventana pierde el foco. Juntarlos cambia el comportamiento, y la pregunta 15 (la piel del aviso) espera el dibujo de Fable. Va en el paso 6.
- **Esconder la barra al bajar** (pregunta 12): hoy ninguna barra lo hace, así que un gancho sin uso no protege nada. Va en el paso 3, con la barra del panel.
- `text-muted-ink` (pregunta 10), `#fffdf8` (18), la letra secundaria y los radios del panel: cambian la vista. Son de los pasos 3 a 5.

---

### Tarea 0: una red que no dependa del reloj

Es la tarea más importante del plan: sin ella, las demás no se pueden dar por buenas. Ninguna línea de `src/` cambia aquí.

**Archivos:**
- Crear: `tests/e2e/capturas-comun.ts` (lo común de las capturas: `quieta`, `sinReloj`, `fotoFija`)
- Modificar: `tests/e2e/capturas-panel.spec.ts` (usa el común), las siete `tests/e2e/capturas*.alumna.ts` (cada `foto` usa `fotoFija`)
- Modificar: `scripts/e2e-hora/correr.sh` (saca `fidelidad/` del contenedor)
- Crear: `scripts/red.cjs` y en `package.json` `"red": "node scripts/red.cjs"`
- Modificar: `scripts/comparar-capturas.ts` (lee `tests/e2e/capturas-inestables.txt`)
- Crear: `tests/e2e/capturas-inestables.txt`

- [ ] **Paso 1: el punto de partida.** `git merge reservas-2` (al 2026-12-07 está en `db8dc4d`, con la 1a ya unida y subida); `P install --frozen-lockfile`; `P test` en verde. Enciende Docker Desktop.
- [ ] **Paso 2: lo común de las capturas.** Mueve `quieta`, `sinReloj` y `ultimoEnOrden` de `tests/e2e/capturas-panel.spec.ts` a `tests/e2e/capturas-comun.ts` (exportadas, sin cambiar su código) y agrega:

```ts
/** La captura de siempre, sin reloj y sin animaciones: lo que la red compara. `fullPage` como la pida cada prueba. */
export async function fotoFija(page: Page, path: string, opciones: { fullPage?: boolean } = {}) {
  await quieta(page);
  await sinReloj(page);
  await ultimoEnOrden(page);
  await page.screenshot({ path, fullPage: opciones.fullPage ?? false, animations: 'disabled', caret: 'hide' });
}
```

  `capturas-panel.spec.ts` importa de ahí y su `foto` llama a `fotoFija(page, \`${SALIDA}/${ancho}/${nombre}.png\`, { fullPage: true })`. En cada `capturas*.alumna.ts`, el `page.screenshot({ path: … })` de su `foto` pasa a `await fotoFija(page, …)` con la misma ruta y sin `fullPage` (las de la alumna son de la vista, como hoy). Lo que cada `foto` hace antes (esperas, cuenta de lo que hay que bajar) se queda. Las capturas de la alumna sirven también para comparar con el dibujo: `sinReloj` cambia horas y fechas por valores fijos en esa imagen; anótalo en el comentario de arriba de cada archivo.
- [ ] **Paso 3: sacar `fidelidad/` del contenedor.** En `scripts/e2e-hora/correr.sh`, el último renglón (`exec ./node_modules/.bin/playwright test --output /salida "$@"`) pasa a:

```sh
# Sin exec: al terminar se copian las capturas (fidelidad/) a /salida para que la red las compare afuera.
./node_modules/.bin/playwright test --output /salida "$@"
estado=$?
[ -d fidelidad ] && cp -r fidelidad /salida/fidelidad
exit $estado
```

  Revisa en el mismo archivo que `--exclude` no deje fuera algo que las capturas necesiten, y que Ctrl+C siga deteniendo la corrida (`--init` en `docker run` lo manda a playwright).
- [x] **Paso 4: `pnpm red`.** Hecho en `scripts/red.cjs` (commits `5213214`, `1f8776c` y el de la revisión): **el script manda, no este texto**. Uso: `pnpm red panel|alumna [--base [--forzar]]`. Una base existente no se rehace sin `--forzar`; junto a la base queda `COMMIT.txt` (commit y si había cambios sin commit, leído antes de correr); comparar sin base sale con 2 antes de lanzar nada; el comparador va siempre estricto (`TOLERANTE=0`, `MAX_PIXELES=0`), sin `shell` y sin `CAP_SALIDA`; `despues-diff/<cual>` se limpia antes de comparar.

  Comprueba que `CAPTURAS` y `TRES_PUNTOS` lleguen adentro del contenedor: si `e2e-hora.cjs` no pasa el entorno a `docker run`, suma `'-e', 'CAPTURAS', '-e', 'TRES_PUNTOS', '-e', 'CAP_SALIDA'` a sus argumentos (con `-e NOMBRE` sin valor, docker copia el del anfitrión) y anótalo en su comentario.
- [ ] **Paso 5: las capturas que no se pueden fijar.** `scripts/comparar-capturas.ts` lee, si existe, `tests/e2e/capturas-inestables.txt`: un renglón por captura (`alumna/celular/2e-oferta-clase.png  # la cuenta regresiva de la oferta`), `#` para el motivo. Esas no hacen fallar la comparación: se listan aparte como «a revisar a mano». Empieza vacío.
- [ ] **Paso 6: la base.** `P red panel --base` y `P red alumna --base`. Esperado: las pruebas pasan y quedan `fidelidad/base/panel` y `fidelidad/base/alumna`.
- [ ] **Paso 7: medir el ruido.** `P red panel` y `P red alumna` dos veces cada una, sin cambiar nada. Esperado: todas iguales. Lo que siga saliendo distinto: primero se intenta fijar en la prueba (`sinReloj`, un orden, esperar a que termine algo); si no se puede (por ejemplo, una cuenta regresiva que cambia de minuto según cuánto tarde la corrida), va a `capturas-inestables.txt` con su motivo. **Si pasan de 20, para y avisa al usuario** antes de seguir: la red de la alumna quedaría corta.
- [ ] **Paso 8: commit.** `git commit -m "Base compartida, paso 0: la red corre en el contenedor a una hora fija (pnpm red panel|alumna), las capturas de la alumna sin reloj ni animaciones y la lista de las que se revisan a mano"`.

### Tarea 1: el arrastre de la hoja, común

Las dos hojas (`kit/sheet.tsx:37-72` y `alumna/sheet.tsx:64-91`) tienen el mismo arrastre, renglón por renglón. La diferencia: la de la alumna no arrastra si no se puede cerrar (`closable`).

**Archivos:**
- Modificar: `src/components/kit/sheet-drag.ts`
- Crear: `src/components/kit/use-sheet-drag.ts`
- Modificar: `src/components/kit/sheet.tsx`, `src/components/alumna/sheet.tsx`
- Prueba: `tests/sheet.test.ts`

- [ ] **Paso 1: la prueba que falla.** Agrega al final de `tests/sheet.test.ts` (y suma `sheetDragStyle` al `import`):

```ts
describe('dónde se pinta la hoja mientras se arrastra', () => {
  it('sin arrastre, en su lugar', () => {
    expect(sheetDragStyle(null)).toBeUndefined();
    expect(sheetDragStyle({ y: 0, dragging: true, dismissed: false })).toBeUndefined();
  });
  it('sigue al dedo', () => {
    expect(sheetDragStyle({ y: 48, dragging: true, dismissed: false })).toEqual({ translate: '0 48px' });
  });
  it('si se soltó abajo, termina de bajar', () => {
    expect(sheetDragStyle({ y: 200, dragging: false, dismissed: true })).toEqual({ translate: '0 105%' });
  });
});
```

- [ ] **Paso 2: que falle.** `P test tests/sheet.test.ts`. Esperado: FALLA, `sheetDragStyle` no existe.
- [ ] **Paso 3: la función pura.** Al final de `src/components/kit/sheet-drag.ts`:

```ts
/** Cuánto bajó la hoja y si se soltó para cerrarse (null: no se está arrastrando). */
export type SheetDrag = { y: number; dragging: boolean; dismissed: boolean } | null;

/** Mientras se arrastra, la hoja sigue al dedo; al soltarla abajo, termina de bajar desde donde quedó. */
export function sheetDragStyle(drag: SheetDrag): { translate: string } | undefined {
  if (drag?.dismissed) return { translate: '0 105%' };
  return drag?.y ? { translate: `0 ${drag.y}px` } : undefined;
}
```

- [ ] **Paso 4: que pase.** `P test tests/sheet.test.ts`. Esperado: PASA.
- [ ] **Paso 5: el gancho.** Crea `src/components/kit/use-sheet-drag.ts`:

```ts
'use client';

import { useRef, useState } from 'react';
import { sheetDragOffset, sheetDragStyle, shouldCloseOnDrag, type SheetDrag } from './sheet-drag';

/**
 * El arrastre de la manija de una hoja en el celular, igual en el panel (kit/sheet.tsx) y en la alumna
 * (alumna/sheet.tsx). Al soltarla más abajo del límite llama a `onDismiss`; si no, regresa.
 * `enabled: false`: la manija no arrastra (una hoja que no se puede cerrar).
 */
export function useSheetDrag({ enabled = true, onDismiss }: { enabled?: boolean; onDismiss: () => void }) {
  // Dónde se tocó la manija (null si no se está arrastrando). En una ref: soltar y perder la captura llegan
  // seguidos y el segundo no debe ver un valor viejo.
  const start = useRef<number | null>(null);
  const [drag, setDrag] = useState<SheetDrag>(null);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enabled || !e.isPrimary || e.button !== 0) return;
    start.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ y: 0, dragging: true, dismissed: false });
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || start.current == null) return;
    setDrag({ y: sheetDragOffset(e.clientY - start.current), dragging: true, dismissed: false });
  };
  const onPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || start.current == null) return;
    const delta = e.clientY - start.current;
    start.current = null;
    if (e.type === 'pointerup' && shouldCloseOnDrag(delta)) {
      setDrag({ y: sheetDragOffset(delta), dragging: false, dismissed: true });
      onDismiss();
    } else {
      setDrag(null);
    }
  };

  return {
    dragging: drag?.dragging ?? false,
    style: sheetDragStyle(drag),
    /** Olvida el arrastre (al terminar de cerrarse). */
    reset: () => {
      start.current = null;
      setDrag(null);
    },
    /** Solo el estado, sin la ref: se puede llamar mientras se dibuja (la hoja del kit, al abrirse por otro lado). */
    clear: () => setDrag(null),
    /** Van en la manija. */
    handle: { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd, onLostPointerCapture: onPointerEnd },
  };
}
```

- [ ] **Paso 6: la hoja del kit lo usa.** En `src/components/kit/sheet.tsx`:
  - `import`: quita `sheetDragOffset, shouldCloseOnDrag` de `./sheet-drag` y agrega `import { useSheetDrag } from './use-sheet-drag';`. `useRef` y `useState` se siguen usando (`heading`, `prevOpen`).
  - Reemplaza desde `// Dónde se tocó la manija…` (renglón 37) hasta `const dragStyle = …` (renglón 72) por:

```tsx
  const drag = useSheetDrag({ onDismiss: () => onOpenChange(false) });
  // Si se abre o se cierra por otro lado, el arrastre de antes ya no cuenta.
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) drag.clear();
  }
```

  - En `<Dialog.Root …>`: `onOpenChangeComplete={(o) => { if (!o) drag.reset(); }}`.
  - En `<Dialog.Popup>`: `data-dragging={drag.dragging ? '' : undefined}` y `style={drag.style}`.
  - En la manija (`<div aria-hidden className="flex h-9 …">`): cambia los cinco `onPointer…`/`onLostPointerCapture` por `{...drag.handle}`.
- [ ] **Paso 7: la hoja de la alumna lo usa.** En `src/components/alumna/sheet.tsx`:
  - `import`: quita `sheetDragOffset, shouldCloseOnDrag` y agrega `import { useSheetDrag } from '@/components/kit/use-sheet-drag';`. Quita `useState` del `import` de React si ya no se usa.
  - Reemplaza los renglones 65 a 91 (desde `// Dónde se tocó la manija` hasta `const dragStyle = …`) por:

```tsx
  const closable = !!onClose;
  const drag = useSheetDrag({ enabled: closable, onDismiss: () => onClose?.() });
```

  - `onOpenChangeComplete={(o) => { if (!o) drag.reset(); }}`.
  - En `<Dialog.Popup>`: `data-dragging={drag.dragging ? '' : undefined}` y `style={drag.style}`.
  - En la manija (renglones 131-135): `{...drag.handle}`.
- [ ] **Paso 8: una prueba de navegador del arrastre (antes no había ninguna).** Escríbela **antes del paso 6**, córrela en verde sobre el código de hoy y vuelve a correrla después de los pasos 6 y 7. Dos archivos:
  - `tests/e2e/arrastre.spec.ts` (panel, solo `telefono`, sesión de la dueña): en `/panel` abre «Más» (`getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: /^Más/ })`). Toma la manija: el primer `div[aria-hidden]` con clase `cursor-grab` dentro del `dialog` «Más». Con `page.mouse` (`down` en su centro, `move` en 5 pasos, `up`): **baja 60 px y suelta** → el diálogo sigue visible; **baja 200 px y suelta** → el diálogo se oculta.
  - `tests/e2e/arrastre.alumna.ts` (alumna, solo `alumna-telefono`, con sesión): una `ASheet` que se cierra (por ejemplo, la de un dato en `/cuenta/datos`). Mismos dos casos.
  - Que la `ASheet` sin `onClose` no se mueve no tiene una pantalla fácil de abrir: se revisa a mano (el final de «Se liberó tu lugar»).
  - Además: `P exec tsc --noEmit`, `P lint`, `P test` limpios.
- [ ] **Paso 9: la red.** Panel y alumna. Esperado: todas iguales.
- [ ] **Paso 10: commit.** `git add src/components/kit/sheet-drag.ts src/components/kit/use-sheet-drag.ts src/components/kit/sheet.tsx src/components/alumna/sheet.tsx tests/sheet.test.ts` y `git commit -m "Base compartida, paso 1: el arrastre de la hoja en un gancho común (useSheetDrag) para el panel y la alumna, sin cambiar cómo se ve"`.

### Tarea 2: el campo de teléfono, común

`phone-field.tsx` (panel) y `alumna/phone-field.tsx` tienen la misma lógica: lista de países en el cliente, el cursor que no salta, pegar con «+» y cambiar de país. Cambia la piel y que la alumna puede recibir el país desde el padre.

**Archivos:**
- Crear: `src/lib/phone-caret.ts`, `src/components/use-phone-input.ts`
- Modificar: `src/components/phone-field.tsx`, `src/components/alumna/phone-field.tsx`
- Prueba: `tests/phone.test.ts`

- [ ] **Paso 1: la prueba que falla.** Al final de `tests/phone.test.ts` (con `import { caretPosition, phoneTyped } from '@/lib/phone-caret';`):

```ts
describe('el cursor del teléfono', () => {
  it('queda después del mismo número de dígitos, aunque se agreguen espacios', () => {
    expect(caretPosition('998 214 5530', 3)).toBe(3);
    expect(caretPosition('998 214 5530', 4)).toBe(5);
    expect(caretPosition('998 214 5530', 10)).toBe(12);
    expect(caretPosition('998', 0)).toBe(0);
  });
});

describe('lo que se escribió en el teléfono', () => {
  it('pegar el número completo cambia el país', () => {
    const r = phoneTyped('+1 415 555 0100', 15, 'MX');
    expect(r.country).toBe('US');
    expect(r.value).toBe(joinPhone('US', '4155550100'));
    expect(r.caretDigits).toBeNull();
  });
  it('escribir guarda los dígitos antes del cursor', () => {
    const r = phoneTyped('998 21', 6, 'MX');
    expect(r.country).toBeUndefined();
    expect(r.value).toBe(joinPhone('MX', '998 21'));
    expect(r.caretDigits).toBe(5);
  });
});
```

  (Suma `joinPhone` al `import` de `@/lib/phone` si no está. Si `splitPhone('+1 415 555 0100', 'MX').country` no da `'US'` en este repo, usa en la prueba el país que devuelva `splitPhone` y anótalo: la prueba mide que se use, no cuál es.)
- [ ] **Paso 2: que falle.** `P test tests/phone.test.ts`. Esperado: FALLA, no existe `@/lib/phone-caret`.
- [ ] **Paso 3: las funciones puras.** Crea `src/lib/phone-caret.ts`:

```ts
import { digitsOf, joinPhone, splitPhone, type CountryCode } from '@/lib/phone';

/** La posición en `shown` que deja `digits` dígitos antes del cursor (al acomodar espacios el cursor no salta). */
export function caretPosition(shown: string, digits: number): number {
  let pos = 0;
  for (let seen = 0; pos < shown.length && seen < digits; pos++) if (/\d/.test(shown[pos])) seen++;
  return pos;
}

/**
 * Qué hacer con lo que se escribió en el número. Si empieza con «+», pegaron el número completo: la lada pasa a
 * su lugar (`country`) y el cursor no se acomoda. Si no, se guarda con el país de ahora y se recuerdan los dígitos
 * que había antes del cursor.
 */
export function phoneTyped(raw: string, selectionStart: number | null, country: CountryCode): { value: string; country?: CountryCode; caretDigits: number | null } {
  if (raw.trim().startsWith('+')) {
    const pasted = splitPhone(raw, country);
    return { value: joinPhone(pasted.country, pasted.national), country: pasted.country, caretDigits: null };
  }
  return { value: joinPhone(country, raw), caretDigits: digitsOf(raw.slice(0, selectionStart ?? raw.length)).length };
}
```

- [ ] **Paso 4: que pase.** `P test tests/phone.test.ts`. Esperado: PASA.
- [ ] **Paso 5: el gancho.** Crea `src/components/use-phone-input.ts`:

```ts
'use client';

import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { countryOptions, formatNational, joinPhone, splitPhone, type CountryCode } from '@/lib/phone';
import { caretPosition, phoneTyped } from '@/lib/phone-caret';

const noop = () => () => {};
/** Los nombres de los países los da cada navegador y no siempre son los del servidor: la lista se arma ya en la pantalla. */
const useOnClient = () => useSyncExternalStore(noop, () => true, () => false);

/**
 * La lógica del celular con su país, igual en el panel (components/phone-field.tsx) y en la alumna
 * (components/alumna/phone-field.tsx): cada uno pone su piel. `prefer` es el país elegido cuando el número no lo
 * dice (+1 compartido); quien lo guarda es el campo, y `setPrefer` lo cambia.
 */
export function usePhoneInput({ value, onChange, prefer, setPrefer }: { value: string; onChange: (value: string) => void; prefer: CountryCode; setPrefer: (c: CountryCode) => void }) {
  const { country, national } = splitPhone(value, prefer);
  const shown = formatNational(country, national);
  const onClient = useOnClient();
  const options = useMemo(() => (onClient ? countryOptions() : []), [onClient]);
  const input = useRef<HTMLInputElement>(null);
  // Cuántos dígitos quedan antes del cursor: al acomodar los espacios, el cursor no salta al final.
  const caret = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = input.current;
    if (caret.current === null || !el || document.activeElement !== el) return;
    const pos = caretPosition(shown, caret.current);
    caret.current = null;
    el.setSelectionRange(pos, pos);
  });

  function type(e: React.ChangeEvent<HTMLInputElement>) {
    const r = phoneTyped(e.target.value, e.target.selectionStart, country);
    if (r.country) setPrefer(r.country);
    caret.current = r.caretDigits;
    onChange(r.value);
  }

  function pick(next: CountryCode) {
    setPrefer(next);
    onChange(joinPhone(next, national));
  }

  return { country, national, shown, options, onClient, input, type, pick };
}
```

- [ ] **Paso 6: el del panel lo usa.** En `src/components/phone-field.tsx`:
  - Quita `noop`, `useOnClient` y los `import` que dejen de usarse (`useLayoutEffect`, `useMemo`, `useRef`, `useSyncExternalStore`, `countryOptions`, `digitsOf`, `formatNational`, `joinPhone`); deja `useState`, `callingCode`, `sharesCode`, `splitPhone`, `type CountryCode`. Agrega `import { usePhoneInput } from '@/components/use-phone-input';`.
  - Reemplaza el cuerpo desde `const { country, national } = …` hasta el final de `function pick` por:

```tsx
  const { country, shown, options, onClient, input, type, pick } = usePhoneInput({ value, onChange, prefer, setPrefer });
```

  - El JSX no cambia.
- [ ] **Paso 7: el de la alumna lo usa.** En `src/components/alumna/phone-field.tsx`:
  - Quita `noop`, `useOnClient` y los `import` que ya no se usen; agrega `import { usePhoneInput } from '@/components/use-phone-input';`.
  - Reemplaza desde `const { country, national } = splitPhone(value, prefer);` hasta el final de `function type` (incluidos `shown`, `onClient`, `options`, `input`, `caret` y el `useLayoutEffect`) por:

```tsx
  const { country, shown, options, input, type, pick } = usePhoneInput({ value, onChange, prefer, setPrefer });
  const name = options.find((o) => o.code === country)?.name ?? country;
```

  - `pickAndClose` queda así:

```tsx
  function pickAndClose(next: CountryCode) {
    pick(next);
    setOpen(false);
  }
```

  - Revisa que `desktop`, `mobile` y `open` sigan antes de su uso; el JSX no cambia.
- [ ] **Paso 8: comprobar.** `tsc`, `lint` y `P test` limpios. Navegador, por archivo (no por título): `E2E_PORT=3109 P exec playwright test --project=preparar --project=computadora --project=telefono --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora datos.alumna entrar.alumna escribenos.alumna contenido.spec inicio.spec`. Esperado: pasan. A mano, en los dos campos: escribir en medio del número (el cursor no salta al final) y pegar «+1 415 555 0100» (cambia el país).
- [ ] **Paso 9: la red.** Panel y alumna. Esperado: todas iguales.
- [ ] **Paso 10: commit.** `git commit -m "Base compartida, paso 1: la lógica del campo de teléfono en un gancho común (usePhoneInput) y sus funciones puras con prueba; las dos pieles no cambian"`.

### Tarea 3: «¿esta sección está abierta?», una sola regla

`isActive` (`shell/nav-items.ts:40`) e `isCurrent` (`lib/alumna/menu.ts:32`) dicen lo mismo: la ruta es la sección o una página hija, y la raíz solo cuenta exacta.

**Archivos:** crear `src/lib/rutas.ts`; modificar `src/components/shell/nav-items.ts` y `src/lib/alumna/menu.ts`; prueba `tests/rutas.test.ts`.

- [ ] **Paso 1: la prueba que falla.** Crea `tests/rutas.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { bajoRuta } from '@/lib/rutas';

describe('bajoRuta', () => {
  it('la misma ruta o una hija', () => {
    expect(bajoRuta('/panel/equipo', '/panel/equipo')).toBe(true);
    expect(bajoRuta('/panel/equipo/123', '/panel/equipo')).toBe(true);
    expect(bajoRuta('/panel/equipos', '/panel/equipo')).toBe(false);
  });
  it('la raíz solo exacta', () => {
    expect(bajoRuta('/panel', '/panel', { raiz: true })).toBe(true);
    expect(bajoRuta('/panel/equipo', '/panel', { raiz: true })).toBe(false);
    expect(bajoRuta('/', '/', { raiz: true })).toBe(true);
    expect(bajoRuta('/clase/1', '/', { raiz: true })).toBe(false);
  });
});
```

- [ ] **Paso 2: que falle.** `P test tests/rutas.test.ts`. Esperado: FALLA.
- [ ] **Paso 3: la función.** Crea `src/lib/rutas.ts`:

```ts
/** ¿`pathname` es `base` o una página hija? Con `raiz`, solo la ruta exacta (Inicio del panel, Reservar de la alumna). */
export function bajoRuta(pathname: string, base: string, { raiz = false }: { raiz?: boolean } = {}): boolean {
  if (raiz) return pathname === base;
  return pathname === base || pathname.startsWith(`${base}/`);
}
```

- [ ] **Paso 4: las dos la usan.** En `nav-items.ts`:

```ts
/** La sección está abierta: la misma ruta o una página hija (Inicio solo en su ruta exacta). */
export function isActive(pathname: string, href: string) {
  return bajoRuta(pathname, href, { raiz: href === '/panel' });
}
```

  En `menu.ts`:

```ts
/** ¿Esta sección es la de la pantalla que se está viendo? */
export function isCurrent(pathname: string, item: { href: string; also?: string[] }): boolean {
  return bajoRuta(pathname, item.href, { raiz: item.href === '/' }) || (item.also ?? []).some((base) => bajoRuta(pathname, base));
}
```

  Con `import { bajoRuta } from '@/lib/rutas';` en los dos.
- [ ] **Paso 5: comprobar.** `P test tests/rutas.test.ts tests/nav.test.ts tests/alumna-menu.test.ts`: pasan. `tsc` y `lint` limpios.
- [ ] **Paso 6: la red.** Panel y alumna (el menú marca lo elegido en las capturas).
- [ ] **Paso 7: commit.** `git commit -m "Base compartida, paso 1: una sola regla para saber qué sección está abierta (bajoRuta), en el menú del panel y en el de la alumna"`.

### Tarea 4: computadora y «menos movimiento», en un solo lugar

**Archivos:**
- Modificar: `src/lib/breakpoints.ts`
- Crear: `src/lib/use-desktop.ts` (con el código de hoy de `src/components/alumna/use-desktop.ts`)
- Modificar: `src/components/alumna/use-desktop.ts` (reexporta), `src/components/shell/command-palette.tsx:18`, `src/components/publish/publish-provider.tsx:46`, `src/app/panel/galeria/gallery-editor.tsx:115-118`, `src/app/panel/usuarios/users-view.tsx:75`, `src/components/alumna/aviso-listo.tsx:58`, `src/components/alumna/congelar/pausa-form.tsx:204-206`, `src/components/alumna/cuenta/tu-salud.tsx:56`, `src/components/alumna/politicas/indice.tsx:60`, `src/components/alumna/mis-clases/camino-linea.tsx:35`
- Prueba: `tests/breakpoints.test.ts`

- [ ] **Paso 1: la prueba que falla.** Crea `tests/breakpoints.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DESKTOP_MQ, REDUCED_MOTION_MQ, isDesktop, prefersReducedMotion } from '@/lib/breakpoints';

afterEach(() => vi.unstubAllGlobals());
const conVentana = (hits: string[]) => vi.stubGlobal('window', { matchMedia: (q: string) => ({ matches: hits.includes(q) }) });

describe('breakpoints', () => {
  it('la computadora empieza en 64rem', () => {
    expect(DESKTOP_MQ).toBe('(width >= 64rem)');
    conVentana([DESKTOP_MQ]);
    expect(isDesktop()).toBe(true);
    conVentana([]);
    expect(isDesktop()).toBe(false);
  });
  it('menos movimiento', () => {
    expect(REDUCED_MOTION_MQ).toBe('(prefers-reduced-motion: reduce)');
    conVentana([REDUCED_MOTION_MQ]);
    expect(prefersReducedMotion()).toBe(true);
  });
});
```

- [ ] **Paso 2: que falle.** `P test tests/breakpoints.test.ts`. Esperado: FALLA.
- [ ] **Paso 3: las constantes y funciones.** Al final de `src/lib/breakpoints.ts`:

```ts
/** «Reducir movimiento» del sistema. */
export const REDUCED_MOTION_MQ = '(prefers-reduced-motion: reduce)';

/** ¿La ventana tiene ancho de computadora ahora? Solo en el navegador. */
export const isDesktop = () => window.matchMedia(DESKTOP_MQ).matches;

/** ¿La persona pidió menos movimiento? Solo en el navegador. */
export const prefersReducedMotion = () => window.matchMedia(REDUCED_MOTION_MQ).matches;
```

- [ ] **Paso 4: que pase.** `P test tests/breakpoints.test.ts`.
- [ ] **Paso 5: `useDesktop` común.** Mueve el archivo: `git mv src/components/alumna/use-desktop.ts src/lib/use-desktop.ts` y crea de nuevo `src/components/alumna/use-desktop.ts` con una sola línea, para no tocar a quien lo importa:

```ts
export { useDesktop } from '@/lib/use-desktop';
```

- [ ] **Paso 6: cambiar las copias en línea** (mismo valor, solo el origen):
  - `command-palette.tsx:18` y `publish-provider.tsx:46`: borra `const isDesktop = () => …` e importa `isDesktop` de `@/lib/breakpoints`.
  - `gallery-editor.tsx:115`: `typeof window !== 'undefined' && !isDesktop()` (el `typeof` se queda); `:118`: `prefersReducedMotion() ? 'auto' : 'smooth'`. Su `import` de `DESKTOP_MQ` (renglón 16) pasa a `isDesktop, prefersReducedMotion`.
  - `users-view.tsx:75`: `if (isDesktop())`; su `import` de `DESKTOP_MQ` (renglón 16) pasa a `isDesktop`.
  - `aviso-listo.tsx:58`, `tu-salud.tsx:56`, `politicas/indice.tsx:60`, `pausa-form.tsx:204`: `prefersReducedMotion()`.
  - `pausa-form.tsx:206`: `const celular = !isDesktop();` (`(min-width: 64rem)` y `(width >= 64rem)` son el mismo corte).
  - `camino-linea.tsx:35`: `const abajo = isDesktop() ? 0 : BARRA_CEL;` (`(width < 64rem)` es lo contrario de `DESKTOP_MQ`).
  - No cambies los `matchMedia(DESKTOP_MQ)` que se suscriben a `change` (`team-list.tsx:39`, `save-bar.tsx:33`, `publish-provider.tsx:78`, `command-palette.tsx:161`): necesitan el objeto, no el valor.
- [ ] **Paso 7: comprobar.** `grep -rn "matchMedia('(prefers-reduced-motion\|matchMedia('(min-width: 64rem\|matchMedia('(width < 64rem" src` no da nada. `tsc`, `lint` y `P test` limpios.
- [ ] **Paso 8: la red.** Panel y alumna.
- [ ] **Paso 8b: a mano, «menos movimiento».** Con la emulación de Chrome (`prefers-reduced-motion: reduce`): la galería del panel salta sin deslizarse al elegir en celular, el aviso «Listo» de la alumna se quita sin animarse, y Tu salud y Políticas llevan al lugar sin deslizarse. Las capturas no lo ven.
- [ ] **Paso 9: commit.** `git commit -m "Base compartida, paso 1: useDesktop, isDesktop y prefersReducedMotion en un solo lugar (lib), sin copias en línea"`.

### Tarea 5: lo que el lector de pantalla oye de un campo

`text-field.tsx:25`, `limited-field.tsx:110`, `phone-field.tsx` (panel) y `alumna/field.tsx:50` arman `aria-describedby` a mano. Se junta solo esa parte. **El orden de los ids no cambia**: es el orden en que se leen. `aria-invalid` y `aria-busy` se quedan como están (son de una línea y cada campo decide cuándo es inválido).

**Archivos:** crear `src/lib/aria-campo.ts`; modificar `src/components/text-field.tsx`, `src/components/limited-field.tsx`, `src/components/phone-field.tsx`, `src/components/alumna/field.tsx`, `src/components/alumna/phone-field.tsx`; prueba `tests/aria-campo.test.ts`.

- [ ] **Paso 1: la prueba que falla.** Crea `tests/aria-campo.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { describedBy } from '@/lib/aria-campo';

describe('describedBy', () => {
  it('junta los ids en el orden dado y salta los vacíos', () => {
    expect(describedBy('a-hint', false, undefined, 'a-error')).toBe('a-hint a-error');
  });
  it('sin ids, nada (no un texto vacío)', () => {
    expect(describedBy(false, null, '')).toBeUndefined();
  });
});
```

- [ ] **Paso 2: que falle.** `P test tests/aria-campo.test.ts`.
- [ ] **Paso 3: la función.** Crea `src/lib/aria-campo.ts`:

```ts
/** `aria-describedby` de un campo: los ids que van, en el orden en que se deben leer; sin ninguno, undefined. */
export function describedBy(...ids: (string | false | null | undefined)[]): string | undefined {
  return ids.filter(Boolean).join(' ') || undefined;
}
```

- [ ] **Paso 4: que pase.**
- [ ] **Paso 5: los campos la usan.**
  - `text-field.tsx:25` y `phone-field.tsx` (panel): `const ids = describedBy(hint && \`${id}-hint\`, error && \`${id}-error\`);`. Usa `ids` en `aria-describedby`; renombra si ya había una variable `describedBy`.
  - `limited-field.tsx:110`: `const ids = describedBy(extraDescribedBy, hint && \`${id}-hint\`, showCount && \`${id}-count\`, over && \`${id}-extra\`, shownError && \`${id}-error\`);` y `'aria-describedby': ids`.
  - `alumna/field.tsx:50` y `alumna/phone-field.tsx`: `aria-describedby={describedBy(error && \`${id}-error\`)}`.
- [ ] **Paso 6: comprobar.** `tsc`, `lint`, `P test`; las pruebas de navegador de accesibilidad: `E2E_PORT=3109 P exec playwright test --project=preparar --project=computadora accesibilidad`. Esperado: pasan.
- [ ] **Paso 7: la red.** Panel y alumna.
- [ ] **Paso 8: commit.** `git commit -m "Base compartida, paso 1: aria-describedby de los campos con una sola función (describedBy), mismo orden de lectura"`.

### Tarea 6: lo que sobra

**Archivos:** borrar `src/components/kit/skeleton.tsx`; modificar `src/app/alumna/alumna.css`.

- [ ] **Paso 1: confirmar que nadie usa el esqueleto del kit.** `grep -rn "kit/skeleton\|<Skeleton" src tests`. Esperado: nada. Si algo sale, no lo borres: anótalo y sigue con el paso 3.
- [ ] **Paso 2: borrarlo.** `git rm src/components/kit/skeleton.tsx`. La clase `.luma-skel` de `globals.css` se queda: la usa la prueba de movimiento reducido (`tests/tokens.test.ts`), y quitarla es otra tarea.
- [ ] **Paso 3: una sola `a-late`.** En `alumna.css` está dos veces, igual (renglones 94-101 y 458-465). Borra la segunda (la que va después de `.a-sk`).
- [ ] **Paso 4: comprobar.** `grep -c "@keyframes a-late" src/app/alumna/alumna.css` da 1. `tsc`, `lint`, `P test`.
- [ ] **Paso 5: la red.** Alumna (el esqueleto de la cuenta usa `a-late`).
- [ ] **Paso 6: commit.** `git commit -m "Base compartida, paso 1: fuera el esqueleto del kit sin uso y la animación a-late repetida"`.

### Tarea 7: la ✕ en círculo carbón, con nombre

La misma clase se repite en `alumna/cabecera.tsx:33`, `alumna/mis-clases/cancelar.tsx:115`, `alumna/mis-clases/quitar-pausa.tsx:92`, `alumna/modal.tsx:56` y `alumna/sheet.tsx:213`. Cambia el tamaño y la posición; lo demás es igual.

**Archivos:** crear `src/components/alumna/cerrar-circulo.ts`; modificar los cinco.

- [ ] **Paso 1: la constante.** Crea `src/components/alumna/cerrar-circulo.ts`:

```ts
/** La ✕ en círculo carbón (D-32): sin tamaño ni posición, que pone cada uso. Al pasar el cursor, tierra. */
export const CERRAR_CIRCULO =
  'grid place-items-center rounded-full bg-ink text-background outline-none transition-colors duration-300 hover:bg-em focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none';
```

- [ ] **Paso 2: los cinco la usan,** con `cn` y solo lo propio de cada uno:
  - `cabecera.tsx:33`: `className={cn(CERRAR_CIRCULO, 'size-10 shrink-0')}`.
  - `cancelar.tsx:115` y `quitar-pausa.tsx:92`: `className={cn(CERRAR_CIRCULO, 'absolute top-0 right-0 size-11 disabled:opacity-50 lg:size-10')}`.
  - `modal.tsx:56`: `cn(CERRAR_CIRCULO, 'absolute top-3 right-3 z-10 size-11')` (dentro del `cn` que ya tiene).
  - `alumna/sheet.tsx:213` (la ✕ de `ASheetHeader`, el uso más común): `cn(CERRAR_CIRCULO, 'size-11 shrink-0', …)`, conservando lo que hoy agrega según `center` y `centerLg`.
  - `quitar-pausa.tsx` no importa `cn`: súmalo (`import { cn } from '@/lib/utils';`).
  - Antes de cambiar cada uno, compara su clase con la constante: si trae algo distinto (otro `hover`, otro `ring`), eso va en lo propio y no se pierde. La de `campana.tsx:193` es otra (`size-9`, `hover:bg-em-photo`, `outline`): no se toca.
- [ ] **Paso 3: comprobar.** `tsc`, `lint`, `P test`.
- [ ] **Paso 4: la red.** Alumna.
- [ ] **Paso 5: commit.** `git commit -m "Base compartida, paso 1: la clase de la ✕ en círculo carbón con nombre (CERRAR_CIRCULO) en sus cinco usos"`.

---

## Paso 2: tokens en capas

### Tarea 8: los valores de la alumna suben a `globals.css`

Hoy solo existen bajo `:root:has([data-alumna])` (`alumna.css:7-25`), así que el panel no los puede usar. Suben a `:root` con nombres neutros, se exponen en `@theme inline` y `alumna.css` los toma por alias: los `--a-*` siguen existiendo y valen lo mismo.

**Nombres** (revisados: ninguno choca con lo que ya hay en `src`):

| Hoy (alumna) | Nuevo en `:root` | En `@theme inline` (clase) |
|---|---|---|
| `--a-card: #ffffff` | `--paper` | `--color-paper` (`bg-paper`) |
| `--a-sand: #e3dbc9` | `--sand` | `--color-sand` |
| `--a-txt2: rgb(44 44 44 / 0.75)` | `--ink-soft` | `--color-ink-soft` |
| `--a-field: rgb(44 44 44 / 0.55)` | `--edge` | `--color-edge` |
| `--a-hair: rgb(44 44 44 / 0.1)` | `--hair` | `--color-hair` |
| `--a-veil: rgb(44 44 44 / 0.45)` | `--veil` | `--color-veil` |
| `--a-copo: #557a96` | `--copo` | `--color-copo` |
| `--a-card-shadow` | `--sh-card` | `--shadow-card` (`shadow-card`) |
| `--a-win` | `--sh-win` | `--shadow-win` |
| `--a-up` | `--sh-up` | `--shadow-up` |
| `--a-ease` | `--e-glide` | `--ease-glide` (`ease-glide`) |
| (nuevo) radio 24 | `--r-card: 1.5rem` | `--radius-card` (`rounded-card`) |
| (nuevo) rojo de la línea | `--irreversible: #a23b2d` | `--color-irreversible` |

- Los nombres de `:root` y los de `@theme` **no se repiten** (`--sh-win` contra `--shadow-win`): con `@theme inline`, `--shadow-win: var(--shadow-win)` sería un ciclo.
- `--r-card` va en `rem` porque es para el panel, que respeta la letra grande (pregunta 4). La alumna no lo usa: sigue con su `24px`.
- `--e-glide` es la curva de la alumna con nombre común (pregunta 5). La del panel (`--e-out`) se queda como está hasta el paso 3.
- `--irreversible` entra sin usarse: es el rojo de «no tiene vuelta» de la línea (pregunta 3). `--err` no cambia.

**Archivos:** modificar `src/app/globals.css`, `src/app/alumna/alumna.css` y `tests/tokens.test.ts`.

- [ ] **Paso 1: la prueba que falla.** Agrega a `tests/tokens.test.ts`:

```ts
const alumna = readFileSync(join(__dirname, '..', 'src', 'app', 'alumna', 'alumna.css'), 'utf8');
const enAlumna = (name: string) => alumna.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim();

describe('capas: lo de la alumna vive en globals.css', () => {
  const capas: [string, string, string][] = [
    ['a-card', 'paper', '#ffffff'],
    ['a-sand', 'sand', '#e3dbc9'],
    ['a-txt2', 'ink-soft', 'rgb(44 44 44 / 0.75)'],
    ['a-field', 'edge', 'rgb(44 44 44 / 0.55)'],
    ['a-hair', 'hair', 'rgb(44 44 44 / 0.1)'],
    ['a-veil', 'veil', 'rgb(44 44 44 / 0.45)'],
    ['a-copo', 'copo', '#557a96'],
    ['a-card-shadow', 'sh-card', '0 4px 24px rgb(178 102 90 / 0.06)'],
    ['a-win', 'sh-win', '0 24px 80px rgb(44 44 44 / 0.22)'],
    ['a-up', 'sh-up', '0 -8px 40px rgb(44 44 44 / 0.18)'],
    ['a-ease', 'e-glide', 'cubic-bezier(0.16, 1, 0.3, 1)'],
  ];
  it.each(capas)('--%s es un alias de --%s, con el mismo valor de antes', (viejo, nuevo, valor) => {
    expect(token(nuevo)).toBe(valor);
    expect(enAlumna(viejo)).toBe(`var(--${nuevo})`);
  });
  it('el radio de tarjeta en rem, para la letra grande del panel', () => {
    expect(token('r-card')).toBe('1.5rem');
    expect(css).toMatch(/--radius-card:\s*var\(--r-card\)/);
  });
  it('el rojo de lo que no tiene vuelta, sin tocar --err', () => {
    expect(token('irreversible')).toBe('#a23b2d');
    expect(token('err')).toBe('#a3362a');
  });
  it('las dos curvas siguen, cada una con su valor', () => {
    expect(token('e-out')).toBe('cubic-bezier(0.22, 1, 0.36, 1)');
    expect(css).toMatch(/--ease-glide:\s*var\(--e-glide\)/);
  });
  it('una curva con nombre común: en el panel vale la suya y en la alumna la suya (decisión del 2026-12-07)', () => {
    expect(token('e-ui')).toBe('var(--e-out)');
    expect(enAlumna('e-ui')).toBe('var(--e-glide)');
    expect(css).toMatch(/--ease-ui:\s*var\(--e-ui\)/);
  });
});
```

  **La curva común (respuesta del usuario del 2026-12-07 a la revisión):** un solo nombre, `--e-ui`, que en el panel vale su curva (`var(--e-out)`) y en la alumna la suya (`var(--e-glide)`, dentro de `:root:has([data-alumna])`). Todavía nadie lo usa, así que nada cambia; las piezas nuevas del panel (Hoy, Clases, Alumnas) usan `ease-ui`, y en el paso 3 pasar el panel a la curva de la alumna es cambiar un renglón.

- [ ] **Paso 2: que falle.** `P test tests/tokens.test.ts`. Esperado: FALLA (no existe `--paper`).
- [ ] **Paso 3: `:root` de `globals.css`.** Después del renglón de `--t-press: …` (renglón 24) y antes del comentario `/* Nombres que usan los componentes de shadcn …`:

```css
  /*
   * La ropa de la alumna (y, desde D-29, la del panel), con nombres neutros. alumna.css la toma por alias (--a-*).
   * Inventario de la base compartida (2026-12-06) y decisiones del usuario (2026-12-07).
   */
  --paper: #ffffff; --sand: #e3dbc9; --ink-soft: rgb(44 44 44 / 0.75);
  --edge: rgb(44 44 44 / 0.55); --hair: rgb(44 44 44 / 0.1); --veil: rgb(44 44 44 / 0.45); --copo: #557a96;
  --sh-card: 0 4px 24px rgb(178 102 90 / 0.06); --sh-win: 0 24px 80px rgb(44 44 44 / 0.22); --sh-up: 0 -8px 40px rgb(44 44 44 / 0.18);
  --e-glide: cubic-bezier(0.16, 1, 0.3, 1);
  /* La curva con nombre común: aquí, la del panel; alumna.css la cambia por la suya. En el paso 3, el panel pasa a --e-glide. */
  --e-ui: var(--e-out);
  /* El radio de las tarjetas de la línea. En rem: el panel respeta la letra grande; la alumna sigue en px. */
  --r-card: 1.5rem;
  /* El rojo de lo que no tiene vuelta (ELECCION-LINEA.md). Todavía sin uso: --err sigue siendo el de hoy. */
  --irreversible: #a23b2d;
```

- [ ] **Paso 4: `@theme inline`.** Antes de `--font-heading: …` (renglón 46):

```css
  --color-paper: var(--paper); --color-sand: var(--sand); --color-ink-soft: var(--ink-soft); --color-edge: var(--edge);
  --color-hair: var(--hair); --color-veil: var(--veil); --color-copo: var(--copo); --color-irreversible: var(--irreversible);
```

  y después de `--shadow-soft: var(--shadow); --shadow-lift: var(--shadow-lg);`:

```css
  --shadow-card: var(--sh-card); --shadow-win: var(--sh-win); --shadow-up: var(--sh-up);
  --radius-card: var(--r-card);
  --ease-glide: var(--e-glide); --ease-ui: var(--e-ui);
```

  Y en `alumna.css`, dentro de `:root:has([data-alumna])`, después de `--a-ease`: `--e-ui: var(--e-glide);`.

  Las sombras nuevas van en px: son de la alumna y la decisión del rem (pregunta 4) es para lo que mide (radio).

- [ ] **Paso 5: los alias en `alumna.css`.** El bloque `:root:has([data-alumna])` (renglones 7-25) queda así (los comentarios de cada valor se quedan):

```css
:root:has([data-alumna]) {
  --a-card: var(--paper);
  /* Arena: lo elegido en el menú y en la barra de abajo. */
  --a-sand: var(--sand);
  --a-txt2: var(--ink-soft);
  /* El contorno de los campos. */
  --a-field: var(--edge);
  /* La línea fina. */
  --a-hair: var(--hair);
  --a-veil: var(--veil);
  --a-win: var(--sh-win);
  --a-up: var(--sh-up);
  --a-card-shadow: var(--sh-card);
  /* El azul del copo (congelar y pausa): `--l-copo` del diseño. */
  --a-copo: var(--copo);
  --a-ease: var(--e-glide);
  /* Lo que ocupa abajo la barra del celular (components/alumna/dock.tsx): el contenido deja ese espacio. Sin barra, 0. */
  --a-bottom: 0px;
}
```

  Suma al comentario de arriba del archivo una línea: «Los valores viven en globals.css (`--paper`, `--sand`…); aquí quedan los nombres de siempre, como alias.»
- [ ] **Paso 6: que pase.** `P test tests/tokens.test.ts`. Esperado: PASA.
- [ ] **Paso 7: comprobar.** `tsc`, `lint`, `P test` y `P build` (Tailwind arma el CSS en el build; un ciclo de variables saldría aquí o en la red).
- [ ] **Paso 8: la red.** **Panel y alumna.** Esperado: todas iguales. Lo que más puede fallar: el orden de los alias (una variable que apunta a otra que no existe pinta transparente) y el `rgb(…)` con espacios.
- [ ] **Paso 9: commit.** `git commit -m "Base compartida, paso 2: los valores de la alumna suben a globals.css con nombres neutros y en @theme (paper, sand, ink-soft, edge, hair, veil, copo, sombras, ease-glide, rounded-card, irreversible); alumna.css los toma por alias y nada cambia a la vista"`.

### Tarea 9: el borde-anillo con nombre

`shadow-[0_0_0_1px_var(--line)]` sale 19 veces en 16 archivos (lista abajo). Pasa a un token y una clase que pintan lo mismo **en 18 de ellas**. Las mezclas con otra sombra (`shadow-[0_0_0_1px_var(--line),…]`, 10) y las de adentro (`inset`, 5) **no se tocan**: cambiarlas es vestir, paso 4.

**Dos trampas que encontró la revisión (y que harían cambiar lo que se ve):**
1. **`twMerge` no reconoce `shadow-line-ring` como sombra** (su tema solo conoce `xs`, `sm`…): lo toma por un color de sombra y, en `cn('shadow-line-ring', 'shadow-[0_0_0_3px_var(--em)]')`, deja las dos. Tailwind escribe `.shadow-line-ring` después de cualquier `.shadow-[…]`, así que ganaría el anillo: la foto elegida de la galería (`gallery-editor.tsx:384-386`, `:461`) perdería su anillo tierra. Arreglo: el paso 3b de abajo, **antes** de reemplazar.
2. **`inicio/estilos.ts:4` (CARD)** convive hoy con la mezcla `shadow-[var(--shadow),0_0_0_1px_var(--line)]` en `inicio/mi-perfil.tsx:81` y `inicio/por-revisar.tsx:17`, y gana la mezcla por el orden del CSS. Con `shadow-line-ring` ganaría el anillo y esas tarjetas perderían su sombra. **CARD se queda con la forma suelta** hasta el paso 4.

Archivos: `src/app/panel/avisos/page.tsx`, `src/app/panel/equipo/solicitudes/[id]/review-parts.tsx`, `src/app/panel/equipo/team-list.tsx`, `src/app/panel/estudio/studio-settings.tsx`, `src/app/panel/galeria/gallery-editor.tsx`, `src/app/panel/inicio/estilos.ts`, `src/app/panel/mi-perfil/my-profile.tsx`, `src/app/panel/usuarios/[id]/member-editor.tsx`, `src/app/panel/usuarios/nueva/page.tsx`, `src/app/panel/usuarios/users-view.tsx`, `src/components/publish/change-list.tsx`, `src/components/publish/history-list.tsx`, `src/components/publish/publish-header.tsx`, `src/components/publish/publish-states.tsx`, `src/components/shell/more-sheet.tsx`, `src/components/ui/card.tsx`, y `src/app/globals.css`, `tests/tokens.test.ts`.

- [ ] **Paso 1: la prueba que falla.** En `tests/tokens.test.ts`:

```ts
describe('el borde-anillo del panel', () => {
  it('es un token con nombre', () => {
    expect(token('line-ring')).toBe('0 0 0 1px var(--line)');
    expect(css).toMatch(/--shadow-line-ring:\s*var\(--line-ring\)/);
  });
});
```

  Y, en el mismo `describe`, que ya no quede la forma suelta en `src` (sin `git`: lee los archivos):

```ts
  it('nadie escribe el borde-anillo a mano', () => {
    const raiz = join(__dirname, '..', 'src');
    const sueltos = (readdirSync(raiz, { recursive: true }) as string[])
      .filter((f) => /\.(tsx?|css)$/.test(f))
      .filter((f) => readFileSync(join(raiz, f), 'utf8').includes('shadow-[0_0_0_1px_var(--line)]'));
    // CARD del Inicio convive con una mezcla que debe ganarle (ver arriba): se viste en el paso 4.
    expect(sueltos.map((f) => f.replaceAll('\\', '/'))).toEqual(['app/panel/inicio/estilos.ts']);
  });
```

  (Suma `readdirSync` al `import` de `node:fs` de arriba del archivo.)

  Y la prueba de `cn` en `tests/utils.test.ts` (créalo si no existe):

```ts
import { describe, expect, it } from 'vitest';
import { cn } from '@/lib/utils';

describe('cn con las sombras y radios con nombre', () => {
  it('una sombra después reemplaza al anillo, como con la forma suelta', () => {
    expect(cn('shadow-line-ring', 'shadow-[0_0_0_3px_var(--em)]')).toBe('shadow-[0_0_0_3px_var(--em)]');
    expect(cn('shadow-line-ring', 'shadow-none')).toBe('shadow-none');
    expect(cn('shadow-card', 'shadow-win')).toBe('shadow-win');
  });
  it('el anillo no se toma por color', () => {
    expect(cn('shadow-line-ring', 'shadow-em')).toBe('shadow-line-ring shadow-em');
  });
  it('rounded-card es un radio', () => {
    expect(cn('rounded-lg', 'rounded-card')).toBe('rounded-card');
  });
});
```

  (Si `shadow-em` no es una clase que exista, cambia ese caso por cualquier color de sombra del tema; lo que se mide es que el anillo no se borre por un color.)
- [ ] **Paso 2: que falle.** `P test tests/tokens.test.ts`.
- [ ] **Paso 3: el token.** En `:root`, después de `--line: …; --field: …;` (renglón 10), en un renglón propio: `--line-ring: 0 0 0 1px var(--line);`. En `@theme inline`, junto a `--shadow-card`: `--shadow-line-ring: var(--line-ring);`.
- [ ] **Paso 3b: `cn` conoce los nombres nuevos.** En `src/lib/utils.ts`, `twMerge` pasa a `extendTailwindMerge` (de `tailwind-merge`):

```ts
import { extendTailwindMerge } from 'tailwind-merge';

/** twMerge con las sombras y radios propios de globals.css (@theme): sin esto los toma por colores y no los reemplaza. */
const twMerge = extendTailwindMerge({ extend: { theme: { shadow: ['line-ring', 'card', 'win', 'up'], radius: ['card'] } } });
```

  Conserva la firma de `cn` (`clsx` y luego `twMerge`). **No sumes `soft` ni `lift`**: cambiaría combinaciones que hoy funcionan. Corre `P test tests/utils.test.ts`: pasa.
- [ ] **Paso 4: reemplazar.** En los 15 archivos (todos menos `inicio/estilos.ts`), `shadow-[0_0_0_1px_var(--line)]` → `shadow-line-ring` (exacto; no toques los que traen coma o `inset`). Con `git grep -l "shadow-\[0_0_0_1px_var(--line)\]" -- src ':!src/app/panel/inicio/estilos.ts' | xargs sed -i 's/shadow-\[0_0_0_1px_var(--line)\]/shadow-line-ring/g'` y revisa el `git diff`: deben ser 18 cambios.
- [ ] **Paso 5: que pase.** `P test tests/tokens.test.ts`.
- [ ] **Paso 6: comprobar.** `tsc`, `lint`, `P test`, `P build`.
- [ ] **Paso 7: la red.** Panel. Esperado: todas iguales; mira sobre todo `galeria` (la foto elegida con su anillo tierra) e `inicio`. **A mano**, porque las capturas no lo ven: Publicar terminado y con error (`publish-header.tsx:33` y `:47`, `shadow-none`) y la revisión de una solicitud (`solicitudes/[id]/review-parts.tsx`), antes y después.
- [ ] **Paso 8: commit.** `git commit -m "Base compartida, paso 2: el borde-anillo del panel con nombre (--line-ring, shadow-line-ring) en 18 de sus 19 usos (CARD del Inicio y las mezclas se visten en el paso 4) y cn que los reconoce"`.

### Tarea 10: el velo del panel con nombre

`bg-[rgba(24,18,12,.44)]` es el velo detrás de la hoja del kit (`kit/sheet.tsx:76`), del cuadro de confirmar (`kit/confirm-dialog.tsx:33`) y del buscador (`shell/command-palette.tsx:232`). El de la alumna es otro (`--veil`, carbón al 45 %). El de `estudio/hours-dialog.tsx:294` (`.28`) es otro valor y no se toca.

**Archivos:** `src/app/globals.css`, los tres de arriba y `tests/tokens.test.ts`.

- [ ] **Paso 1: la prueba que falla.**

```ts
it('el velo del panel es un token', () => {
  expect(token('scrim')).toBe('rgba(24, 18, 12, 0.44)');
  expect(css).toMatch(/--color-scrim:\s*var\(--scrim\)/);
});
```

- [ ] **Paso 2: que falle.**
- [ ] **Paso 3: el token.** En `:root`, junto a `--line-ring`: `--scrim: rgba(24, 18, 12, 0.44);` (con el comentario «El velo detrás de las hojas y ventanas del panel; el de la alumna es --veil»). En `@theme inline`: `--color-scrim: var(--scrim);`.
- [ ] **Paso 4: reemplazar.** En los tres, `bg-[rgba(24,18,12,.44)]` → `bg-scrim`.
- [ ] **Paso 5: que pase; comprobar** (`tsc`, `lint`, `P test`, `P build`).
- [ ] **Paso 6: la red.** Panel: `armazon-buscador` (computadora) y `armazon-mas` (la hoja del kit a 390) lo ven. El cuadro de confirmar **no sale en las capturas**: compruébalo a mano una vez, con una captura suelta antes y después (por ejemplo, quitar a alguien del equipo a 1280, sin confirmar), y anótalo en el commit.
- [ ] **Paso 7: commit.** `git commit -m "Base compartida, paso 2: el velo del panel con nombre (--scrim, bg-scrim) en la hoja, el cuadro de confirmar y el buscador"`.

### Tarea 11: el espacio de abajo de la alumna, de una sola fuente

En `alumna.css:28-33`, con la barra, `--a-bottom` y `--bottom-h` valen lo mismo y están escritos dos veces.

**Archivos:** `src/app/alumna/alumna.css`.

- [ ] **Paso 1: un solo valor.** Deja el bloque así:

```css
@media (width < 64rem) {
  :root:has([data-alumna-dock]) {
    --a-bottom: calc(76px + env(safe-area-inset-bottom));
    /* Los avisos (sonner) flotan arriba de la barra: usan la misma variable que el panel. */
    --bottom-h: var(--a-bottom);
  }
}
```

- [ ] **Paso 2: comprobar.** `P test`, `P build`.
- [ ] **Paso 3: la red.** Alumna. Además, a mano: en la alumna a 390, un aviso de sonner (por ejemplo, el «Deshacer» de Tus avisos) sigue arriba de la barra.
- [ ] **Paso 4: commit.** `git commit -m "Base compartida, paso 2: el espacio de abajo de la alumna sale de --a-bottom, sin escribirlo dos veces"`.

---

### Tarea 12: cierre

- [x] **Paso 1: todo en verde.** `P exec tsc --noEmit`, `P lint` (0 errores), `P test`, `P build`.
- [x] **Paso 2: el navegador completo.** `E2E_PORT=3109 P test:e2e`. Esperado: sin fallos nuevos. Si sale `reservar.alumna.ts:42` en `alumna-telefono` un lunes, es la falla conocida (1a, `RUTA-EJECUCION-2.md`); si 1a ya se unió y se trajo `reservas-2`, no debe salir.
- [x] **Paso 3: la red completa, una última vez.** Panel y alumna contra `fidelidad/base`. Esperado: todas iguales.
- [x] **Paso 4: autorrevisión** con superpowers:requesting-code-review en agente aparte (Opus, high), contra este plan y las decisiones del 2026-12-07.
- [x] **Paso 5: anotar.** En `luma\RUTA-EJECUCION-2.md` y en la fila 2c de `luma\HOJA-DE-RUTA.md` («Olas para terminar el 2»): hecho, con la fecha y el último commit, sin unir. **No unir ni subir sin el OK del usuario.** Al unirse, se abre la 3b (C8 revisa a la alumna ya con los tokens nuevos) y la 3d (paso 3).

#### Cierre de la tarea 12 (2026-12-08, sobre `a663c91`)

- **Paso 1:** tsc 0; lint 0 errores (30 avisos, los de siempre); Vitest 3036 pasan (219 archivos, 2 fallos esperados, 10 por hacer); build bien.
- **Paso 2:** navegador completo con `E2E_PORT=3109`, un martes: 520 pasan, 383 se saltan y ninguna falla.
- **Paso 3:** red del panel 72 de 72 iguales. Red de la alumna 512 de 515: salen distintas `computadora/2f-salud-falta`, `-guardando` y `-sin-internet`, con 2057 píxeles cada una. Es el borde del cuadro «Cuéntanos cuál» de Tu salud, que en la ventana aparece 1 px más abajo, mientras la letra queda en su lugar. Con el mismo commit, la corrida anterior dio 515 de 515, así que no sale del código: se vuelve a comprobar en la red de después de traer `reservas-2`.
- **Paso 4:** autorrevisión aparte (Opus, high) de `7bb02ec..a663c91`. Salió **aprobada con menores**, sin nada crítico ni importante. Sus menores quedan abajo.
- **Paso 5:** anotado aquí. Marcar la 2c en `HOJA-DE-RUTA.md` y la nota de `RUTA-EJECUCION-2.md` le toca a la sesión principal. **Nada se une ni se sube sin el OK del usuario.**

**Lo que esta sesión no cerró** (para el usuario o para el paso que se indica):

- **Foco de `src/app/alumna/entrar/code-step.tsx:78-82`.** Queda fuera del plan (es de accesibilidad y de la app). Pide el foco dentro de un `requestAnimationFrame`, que a veces llega cuando el cuadro sigue deshabilitado. Así, tras un código equivocado, la alumna puede quedarse sin foco. La foto pone el foco a la fuerza (`capturas.alumna.ts:38-47`). Falta que el usuario diga dónde entra.
- **Foto inestable de la oferta** (`2e-oferta-*`, 1879 px, el texto «1 h 30 min» del aro). No salió en las últimas corridas ni en esta. No tiene causa encontrada y no está en `capturas-inestables.txt`.
- **`.luma-skel` y `@keyframes luma-shimmer`** (`globals.css:237-238` y la regla de «menos movimiento» de la 248) se quedan como CSS que nadie usa. Se quitan o se usan en el paso 3.
- **La prueba «nadie escribe el velo a mano»** (`tests/tokens.test.ts:115`) busca una sola grafía, `bg-[rgba(24,18,12,.44)]`. Se le escapan las demás formas de escribir el mismo velo (con espacios, con `0.44`, en `style` o en hexadecimal). **Hecho el 2026-12-08 en `72dc32f`:** la del velo y la del anillo buscan con expresión regular, y el anillo pasó a `0 0 0 1px var(--line)` en `@theme inline` (menores 1 y 2 de la revisión final).
- **Copias de la regla «ruta o hija»**, para el paso 3: `conBarra` en `src/lib/alumna/menu.ts:45-46`, `under` en `src/lib/alumna/host.ts:60`, `src/lib/alumna/safe-return.ts:26` y `src/components/shell/breadcrumbs.tsx:49` (solo hijas: `p !== h && bajoRuta(p, h)`). Podrían usar `bajoRuta`.
- **`sinReloj`** (`tests/e2e/capturas-comun.ts:34`) reescribe todas las horas, fechas y duraciones de la página, y pierde la mayúscula de «Hace». **Hay que limitarla antes de los pasos 3 a 5** a lo que depende del tiempo corrido.
- **Menores de la autorrevisión:**
  - (a) `cn` (`src/lib/utils.ts:5`): `tailwind-merge` lee las mezclas entre corchetes que empiezan con `var(` (`shadow-[var(--shadow),…]`) como color de sombra. Junto a `shadow-line-ring`, ganaría el anillo y la tarjeta perdería su sombra. Hoy ningún uso la pisa. En el paso 4, sumar un validador de sombra para las mezclas con coma, con su caso en `tests/utils.test.ts`.
  - (b) `pausa-form.tsx:207` y `camino-linea.tsx:35` siguen escribiendo `64rem` a mano, a propósito. Se decidió en la revisión de la tarea 4, aunque sus pasos 6 y 7 pedían cambiarlas. No es un olvido.
  - (c) `scripts/red.cjs:35` dice `const salida =path.join(…)`, sin el espacio. Es solo formato. **Corregido el 2026-12-08.**
  - (d) El orden de «Ver movimientos» en `scripts/e2e-prepare.ts:94-102` supone que la base y el script leen el mismo reloj. Se cumple con PGlite y en el contenedor; con un Postgres de otro reloj podría fallar.
- Menor de antes, sin hacer: `detener` de `capturas-2e-avisos.alumna.ts:297-304` se usa una sola vez (se deja así). La prueba de Vitest de `a-late` **ya existe** (`tests/tokens.test.ts`, «la animación a-late de la alumna, una sola»; la sumó la tarea 6): esta nota decía que faltaba y estaba mal (menor 5 de la revisión final, corregido el 2026-12-08).
