'use client';

import { ErrorDeReporte } from '@/components/panel/reportes/error-de-reporte';

export default function ErrorDeClases({ retry, reset }: { error: unknown; retry: () => void; reset: () => void }) {
  return <ErrorDeReporte titulo="Clases" retry={retry} reset={reset} />;
}
