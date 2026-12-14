<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Pruebas y uniones

Cada commit se prueba una sola vez y es el mismo que entra: se trae `reservas-2` a la rama, se sube, se espera a CI y «Red», se lee la lista de fotos de la «Red» (en una rama sale en verde aunque haya cambios) y se une con `git merge --ff-only`. Al subir `reservas-2`, GitHub ve que ese commit ya pasó y no lo repite; con `--no-ff` nace otro commit y se prueba todo otra vez. Varias ramas listas se juntan en una sola y se prueba esa. Solo documentos: no esperan. Una prueba que a veces falla es una falla: se busca la causa, no se repite hasta que pase.

## Antes de escribir una función o una pieza

Busca si ya existe (`git grep`). Lo que el panel y la app de la alumna hacen igual vive una vez en `src/lib` (`fechas-es.ts`, `text.ts`, `rutas.ts`, `breakpoints.ts`, `use-desktop.ts`, `use-ventana.ts`, `use-en-cliente.ts`, `teclas.ts`, `aria-campo.ts`, `curva.ts`). Las pieles de cada cara no se comparten: salen de su dibujo. `tests/sin-copias.test.ts` falla si vuelve una copia.
