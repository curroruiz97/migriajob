import type { ReactNode } from 'react';

/**
 * Facturación la ven el equipo (todas las empresas) y cada empresa cliente
 * (la suya). La página decide qué enseña según quién mira; ver page.tsx.
 */
export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
