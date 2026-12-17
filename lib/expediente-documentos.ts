/**
 * Tipos de documento del expediente migratorio, en el orden en que los pidió
 * Talnet. La lista debe coincidir con el CHECK de `expediente_documents.doc_type`
 * (migración 0024).
 */
export const TIPOS_DOCUMENTO_EXPEDIENTE = [
  { key: 'dni', label: 'DNI' },
  { key: 'fotografia', label: 'Fotografía' },
  { key: 'cv', label: 'CV' },
  { key: 'legajo', label: 'Legajo' },
  { key: 'cul', label: 'CUL' },
  { key: 'certificado_trabajo', label: 'Certificados de trabajo' },
  { key: 'antecedentes_penales', label: 'Antecedentes penales' },
  { key: 'antecedentes_policiales', label: 'Antecedentes policiales' },
  { key: 'antecedentes_judiciales', label: 'Antecedentes judiciales' },
  { key: 'contrato', label: 'Contratos' },
  { key: 'carta_oferta', label: 'Carta oferta' },
  { key: 'acuerdo_migratorio', label: 'Acuerdo migratorio' },
  { key: 'otro', label: 'Otros documentos' },
] as const;

export type TipoDocumentoExpediente = (typeof TIPOS_DOCUMENTO_EXPEDIENTE)[number]['key'];

export function etiquetaDocumento(key: string): string {
  return TIPOS_DOCUMENTO_EXPEDIENTE.find((t) => t.key === key)?.label ?? key;
}
