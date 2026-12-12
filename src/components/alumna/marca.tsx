import { cn } from '@/lib/utils';

/**
 * «LÜMA» en Young Serif de 24 px, como la cabecera y el menú del diseño (`.marca` de linea.css). En celular y tableta se
 * apaga mientras está el aviso de «Listo» (`data-apaga-con-aviso`, alumna.css; 4c, `e-av-*`), en todas las cabeceras.
 */
export function Marca({ className, ...rest }: Omit<React.ComponentProps<'span'>, 'children'>) {
  return (
    <span data-apaga-con-aviso="cel" {...rest} className={cn('font-heading text-2xl leading-8 tracking-[-0.025em] text-ink', className)}>
      LÜMA
    </span>
  );
}
