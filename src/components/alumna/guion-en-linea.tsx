'use client';

/**
 * Un guion en línea que corre una vez, al cargar la página. En el servidor sale `text/javascript` y el navegador lo
 * corre mientras lee el HTML. Si React lo vuelve a crear en el navegador, sale `text/plain`: no corre otra vez y React
 * no avisa «Encountered a script tag». `suppressHydrationWarning` acepta la diferencia del `type` al hidratar.
 */
export function GuionEnLinea({ html }: { html: string }) {
  return <script type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: html }} />;
}
