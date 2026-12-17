/** Etiquetas de las consultas de /contacto. */

export const ROL_CONSULTA: Record<string, string> = {
  company: 'Empresa',
  candidate: 'Candidato',
  partner: 'Colaborador',
  other: 'Otro',
};

export const MERCADO_CONSULTA: Record<string, string> = {
  es: 'España',
  pe: 'Perú',
};

/** Enlace de WhatsApp a partir de un teléfono escrito a mano. */
export function enlaceWhatsApp(telefono: string | null | undefined, texto?: string): string | null {
  if (!telefono) return null;
  let digitos = telefono.replace(/\D/g, '');
  if (digitos.startsWith('00')) digitos = digitos.slice(2);
  // Nueve cifras que empiezan por 6, 7, 8 o 9: móvil o fijo español sin prefijo.
  if (digitos.length === 9 && /^[6-9]/.test(digitos)) digitos = `34${digitos}`;
  if (digitos.length < 8) return null;
  return `https://wa.me/${digitos}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`;
}
