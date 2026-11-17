import { Lock } from 'lucide-react';

export function NoAccess() {
  return (
    <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-8 text-center">
      <Lock className="mx-auto mb-4 size-8 text-muted-foreground" aria-hidden />
      <h1 className="mb-2 font-heading text-2xl">No tienes acceso a esta sección</h1>
      <p className="text-muted-foreground">Si la necesitas, pídele acceso a una dueña.</p>
    </div>
  );
}
