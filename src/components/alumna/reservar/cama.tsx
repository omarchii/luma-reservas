/** El reformer visto desde arriba (`CAMA` de pantallas.js). Sus colores los pone `.a-ref` según el estado (alumna.css); `data-cama` es lo que se apaga si está ocupado. */
export function CamaSvg() {
  return (
    <svg data-cama viewBox="0 0 60 140" aria-hidden focusable="false" className="block h-auto w-full overflow-visible fill-none [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2]">
      <path className="stroke-ink" d="M13 16v118M47 16v118M9 134h42" />
      <path className="stroke-ink" d="M5 32V14h50v18" />
      <path className="stroke-ink opacity-50 [stroke-width:1.5]" d="M22 38v11M28 38v11M34 38v11M40 38v11" />
      <rect data-ca x="12" y="56" width="36" height="60" rx="7" />
      <rect data-hm x="16" y="100" width="8" height="9" rx="3" />
      <rect data-hm x="36" y="100" width="8" height="9" rx="3" />
      <rect data-hm x="24" y="110" width="12" height="4" rx="2" />
    </svg>
  );
}
