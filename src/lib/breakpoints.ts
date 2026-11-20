/**
 * La frontera entre el armazón del celular y el de computadora: desde 1024 px (64rem, `lg` de Tailwind)
 * hay menú lateral; por debajo, la barra de abajo. Todo `matchMedia` que decide entre los dos usa esto.
 * En rem, como Tailwind: la media query usa la letra del navegador, no la que se elige en Mi cuenta.
 */
export const DESKTOP_MQ = '(width >= 64rem)';
