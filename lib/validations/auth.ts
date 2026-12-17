import { z } from 'zod';

export const signInSchema = z.object({
  email: z.string().email('Email no válido'),
  password: z.string().min(8, 'Mínimo 8 caracteres'),
});

export const signUpSchema = signInSchema
  .extend({
    fullName: z.string().trim().min(2, 'Mínimo 2 caracteres').max(120),
    role: z.enum(['candidate', 'employer']).default('candidate'),
    documentType: z.string().trim().max(40).optional(),
    documentNumber: z.string().trim().max(40).optional(),
  })
  // El candidato da nombre y apellidos y su documento desde el registro
  // (ajustes de Talnet, punto 9): sin ellos no se detectan duplicados.
  .superRefine((d, ctx) => {
    if (d.role !== 'candidate') return;
    if (!esNombreCompleto(d.fullName)) {
      ctx.addIssue({ code: 'custom', path: ['fullName'], message: 'Escribe tu nombre y tus apellidos.' });
    }
    if (!d.documentNumber || normalizarDocumento(d.documentNumber).length < 5) {
      ctx.addIssue({
        code: 'custom',
        path: ['documentNumber'],
        message: 'Escribe tu número de documento (DNI, pasaporte…).',
      });
    }
  });

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;

/** Tipos de documento, con la misma escritura que ya usan los importados. */
export const TIPOS_DOCUMENTO_IDENTIDAD = ['DNI', 'Pasaporte', 'NIE', 'Carné de Extranjería', 'Otro'] as const;

/**
 * Nombre y apellidos: al menos dos palabras. Talnet lo pide para detectar
 * perfiles duplicados y porque el expediente se tramita con el nombre real.
 */
export function esNombreCompleto(nombre: string): boolean {
  return nombre.trim().split(/\s+/).filter((p) => p.length >= 2).length >= 2;
}

export function normalizarDocumento(doc: string): string {
  return doc.replace(/[\s.\-]/g, '').toUpperCase();
}
