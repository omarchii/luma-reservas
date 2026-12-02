import { aInlineLink } from '@/components/alumna/text-link';
import { PRIVACY_URL, TERMS_URL } from '@/lib/alumna/legal';

/** «Al continuar aceptas…», al pie de Entrar. Las ligas abren la web del estudio en otra pestaña (el 2f trae la página propia). */
export function LegalLine() {
  return (
    <p className="text-sm leading-normal text-(--a-txt2)">
      Al continuar aceptas los{' '}
      <a href={TERMS_URL} target="_blank" rel="noreferrer" className={aInlineLink}>
        Términos
      </a>{' '}
      y el{' '}
      <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className={`${aInlineLink} whitespace-nowrap`}>
        Aviso de privacidad
      </a>
      .
    </p>
  );
}
