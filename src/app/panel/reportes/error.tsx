'use client';

import { ErrorDeReporte } from '@/components/panel/reportes/error-de-reporte';

export default function ErrorDeReportes({ retry, reset }: { error: unknown; retry: () => void; reset: () => void }) {
  return <ErrorDeReporte titulo="Reportes" portada retry={retry} reset={reset} />;
}
