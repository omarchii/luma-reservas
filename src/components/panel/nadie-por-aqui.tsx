import { CircleCheck } from 'lucide-react';

/** Un grupo de alumnas sin nadie: el del filtro de Alumnas y el de Reportes › Alumnas. `nivel`: el de su título en la página. */
export function NadiePorAqui({ nivel: Titulo }: { nivel: 'h2' | 'h3' }) {
  return (
    <div className="flex flex-col items-center gap-1 px-2 py-10 text-center">
      <CircleCheck aria-hidden className="mb-1.5 size-7 text-em" strokeWidth={1.8} />
      <Titulo className="font-sans text-[1.0625rem] font-medium">Nadie por aquí</Titulo>
      <p className="text-[0.875rem] text-muted-ink">Ahora no hay ninguna alumna en este grupo.</p>
    </div>
  );
}
