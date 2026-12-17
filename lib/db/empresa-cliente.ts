import 'server-only';

import { createClient } from '@/lib/supabase/server';
import { firmarRutas } from '@/lib/storage/privado';

/**
 * Datos de la relación con una empresa cliente: servicios contratados, su
 * avance, facturas, documentos del acuerdo y expedientes de sus candidatos.
 *
 * Se lee con la sesión de quien mira: las políticas de la 0024 dejan al
 * equipo leerlo todo y a la empresa solo lo suyo. Los enlaces a archivos se
 * firman solo para filas que la consulta ya ha devuelto, es decir, que quien
 * mira tiene derecho a ver.
 */

export type Servicio = {
  id: string;
  concept: string;
  description: string | null;
  amount: number;
  currency: string;
  progress_pct: number;
  status: string;
  started_at: string | null;
  created_at: string;
};

export type Factura = {
  id: string;
  service_id: string | null;
  number: string | null;
  concept: string;
  issue_date: string;
  due_date: string | null;
  amount: number;
  currency: string;
  status: string;
  paid_at: string | null;
  file_name: string | null;
  url: string | null;
};

export type DocumentoEmpresa = {
  id: string;
  service_id: string | null;
  doc_type: string;
  title: string;
  file_name: string;
  created_at: string;
  url: string | null;
};

export type Resumen = {
  contratado: number;
  facturado: number;
  cobrado: number;
  pendiente: number;
  vencido: number;
  avance: number; // 0-100, media de los servicios activos ponderada por importe
};

export async function cargarFacturacionEmpresa(companyId: string) {
  const supabase = await createClient();
  const [{ data: servicios }, { data: facturas }, { data: documentos }] = await Promise.all([
    supabase
      .from('company_services')
      .select('id, concept, description, amount, currency, progress_pct, status, started_at, created_at')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false }),
    supabase
      .from('company_invoices')
      .select('id, service_id, number, concept, issue_date, due_date, amount, currency, status, paid_at, file_path, file_name')
      .eq('company_id', companyId)
      .order('issue_date', { ascending: false }),
    supabase
      .from('company_documents')
      .select('id, service_id, doc_type, title, file_path, file_name, created_at')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false }),
  ]);

  const enlaces = await firmarRutas('empresas', [
    ...(facturas ?? []).map((f) => f.file_path),
    ...(documentos ?? []).map((d) => d.file_path),
  ]);

  const listaServicios: Servicio[] = (servicios ?? []).map((s) => ({ ...s, amount: Number(s.amount) }));
  const listaFacturas: Factura[] = (facturas ?? []).map((f) => ({
    id: f.id,
    service_id: f.service_id,
    number: f.number,
    concept: f.concept,
    issue_date: f.issue_date,
    due_date: f.due_date,
    amount: Number(f.amount),
    currency: f.currency,
    status: f.status,
    paid_at: f.paid_at,
    file_name: f.file_name,
    url: f.file_path ? enlaces[f.file_path] ?? null : null,
  }));
  const listaDocumentos: DocumentoEmpresa[] = (documentos ?? []).map((d) => ({
    id: d.id,
    service_id: d.service_id,
    doc_type: d.doc_type,
    title: d.title,
    file_name: d.file_name,
    created_at: d.created_at,
    url: enlaces[d.file_path] ?? null,
  }));

  return {
    servicios: listaServicios,
    facturas: listaFacturas,
    documentos: listaDocumentos,
    resumen: resumir(listaServicios, listaFacturas),
  };
}

export function resumir(servicios: Servicio[], facturas: Factura[]): Resumen {
  const hoy = new Date().toISOString().slice(0, 10);
  const vigentes = servicios.filter((s) => s.status !== 'cancelado');
  const contratado = vigentes.reduce((t, s) => t + s.amount, 0);
  const validas = facturas.filter((f) => f.status !== 'anulada');
  const facturado = validas.reduce((t, f) => t + f.amount, 0);
  const cobrado = validas.filter((f) => f.status === 'pagada').reduce((t, f) => t + f.amount, 0);
  const vencido = validas
    .filter((f) => f.status === 'pendiente' && f.due_date && f.due_date < hoy)
    .reduce((t, f) => t + f.amount, 0);

  // Avance: ponderado por importe; si no hay importes, media simple.
  let avance = 0;
  if (vigentes.length > 0) {
    avance =
      contratado > 0
        ? vigentes.reduce((t, s) => t + s.progress_pct * s.amount, 0) / contratado
        : vigentes.reduce((t, s) => t + s.progress_pct, 0) / vigentes.length;
  }

  return { contratado, facturado, cobrado, pendiente: facturado - cobrado, vencido, avance: Math.round(avance) };
}

export function euros(n: number, moneda = 'EUR'): string {
  return n.toLocaleString('es-ES', { style: 'currency', currency: moneda, minimumFractionDigits: 2 });
}

export const ETIQUETA_DOC_EMPRESA: Record<string, string> = {
  contrato: 'Contrato',
  acuerdo: 'Acuerdo',
  propuesta: 'Propuesta',
  otro: 'Documento',
};
