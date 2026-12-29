'use client';

import { ErrorDeReporte } from '@/components/panel/reportes/error-de-reporte';

export default function ErrorDeAlumnas({ retry, reset }: { error: unknown; retry: () => void; reset: () => void }) {
  return <ErrorDeReporte titulo="Alumnas" retry={retry} reset={reset} />;
}
