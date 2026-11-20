import { Badge } from '@/components/ui/badge';

export type PillTone = 'neutral' | 'accent' | 'ok' | 'warn' | 'err';

/** Pastilla de estado (kit .pill). El tono acompaña al texto, nunca lo reemplaza. */
export function Pill({ tone = 'neutral', children, className }: { tone?: PillTone; children: React.ReactNode; className?: string }) {
  return (
    <Badge variant={tone} className={className}>
      {children}
    </Badge>
  );
}
