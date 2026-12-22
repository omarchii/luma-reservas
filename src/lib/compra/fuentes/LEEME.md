# Letras del PDF del recibo

Las carga solo `src/lib/compra/recibo-pdf.tsx` (el PDF de «Descargar»). Licencia SIL Open Font License 1.1 (`OFL-*.txt`).

- `YoungSerif-400.ttf`: `ofl/youngserif/YoungSerif-Regular.ttf` del repo `google/fonts`, sin cambios.
- `Outfit-400.ttf`, `Outfit-500.ttf`, `Outfit-600.ttf`: instancias fijas de `ofl/outfit/Outfit[wght].ttf` del repo
  `google/fonts` (el PDF no lee fuentes variables), hechas con
  `python -m fontTools.varLib.instancer Outfit[wght].ttf wght=<peso> --static --update-name-table` (fontTools 4.60.1).

Bajadas el 2026-12-20.
