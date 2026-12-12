import { Forma } from '@/components/panel/forma';

export default function CargandoAlumnas() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <p className="text-[13px] text-muted-foreground">Cargando las alumnas…</p>
      {/* Un hueso por renglón de la lista. El alto lo fija la tarea 6 con el del renglón que construye (`lista-*`). */}
      <Forma alto={64} renglones={6} />
    </div>
  );
}
