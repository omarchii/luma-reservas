import { cn } from '@/lib/utils';

/**
 * «Paso 2 de 3 · Tu plan», con sus barras arriba (`pasoCab` en pantallas.js, forma «barras»). En la hoja del alta (Tus datos
 * y Conócete, las únicas que lo llevan) baja 2 px, en todos los anchos: `.ln .pv-hoja .pv-c{margin-top:2px}` de la línea
 * (crítica de la alumna, `_local-critica-alumna-l.html:858`). En celular empieza a 34 de la orilla (manija 16, 16 de aire y
 * 2); en tableta y computadora, a 34 (32 de relleno y 2).
 */
export function AStepHeader({ n, of, name }: { n: number; of: number; name: string }) {
  return (
    <div className="mt-0.5 flex flex-col gap-3.5">
      <div aria-hidden className="flex gap-1.5">
        {Array.from({ length: of }, (_, i) => (
          <i key={i} className={cn('h-[3px] flex-1 rounded-sm', i < n ? 'bg-ink' : 'bg-ink/15')} />
        ))}
      </div>
      <p className="text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase">
        Paso {n} de {of} · {name}
      </p>
    </div>
  );
}
