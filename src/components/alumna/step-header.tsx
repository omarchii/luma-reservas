import { cn } from '@/lib/utils';

/** «Paso 2 de 3 · Tu plan», con sus barras arriba (`pasoCab` en pantallas.js, forma «barras»). */
export function AStepHeader({ n, of, name }: { n: number; of: number; name: string }) {
  return (
    <div className="flex flex-col gap-3.5">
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
