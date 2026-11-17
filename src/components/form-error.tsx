'use client';

import { useEffect, useRef } from 'react';

// Mensaje de error del formulario. Al aparecer recibe el foco (a menos que
// se mande el foco a un campo con `focusMessage={false}`), para que las
// personas con lector de pantalla lo escuchen.
export function FormError({
  id,
  message,
  focusMessage = true,
}: {
  id: string;
  message: string | null;
  focusMessage?: boolean;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (message && focusMessage) ref.current?.focus();
  }, [message, focusMessage]);
  if (!message) return null;
  return (
    <p
      ref={ref}
      id={id}
      role="alert"
      tabIndex={-1}
      className="rounded-xl bg-destructive/10 px-4 py-3 text-destructive outline-none"
    >
      {message}
    </p>
  );
}
