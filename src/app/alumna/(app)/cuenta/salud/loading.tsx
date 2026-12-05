import { EsqueletoTuSalud } from '@/components/alumna/cuenta/esqueleto-datos';
import { AppColumns } from '@/components/alumna/shell';

/** Las carpetas son hermanas: `/cuenta/salud` no hereda el esqueleto de `datos`. */
export default function Loading() {
  return (
    <AppColumns>
      <EsqueletoTuSalud />
    </AppColumns>
  );
}
