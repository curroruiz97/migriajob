'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { safeAction } from '@/lib/actions/safe';
import { borrarPrivado } from '@/lib/storage/privado';
import { TIPOS_DOCUMENTO_EXPEDIENTE } from '@/lib/expediente-documentos';
import type { Database } from '@/lib/supabase/types';

type JourneyStage = Database['public']['Enums']['journey_stage'];
type PaymentStatus = Database['public']['Enums']['payment_status'];
type PaymentConcept = Database['public']['Enums']['payment_concept'];
type ObservationCategory = Database['public']['Enums']['observation_category'];

async function requireAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('No autenticado');

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();
  if (profile?.role !== 'admin') throw new Error('Acceso denegado');

  return { user, supabase };
}

// ============ JOURNEY STAGE ============

export async function updateJourneyStageAction(
  journeyId: string,
  stage: JourneyStage,
  message?: string
) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();

    const { error } = await supabase
      .from('candidate_journey')
      .update({
        current_stage: stage,
        ...(message !== undefined ? { stage_message: message } : {}),
      })
      .eq('id', journeyId);

    if (error) return { error: error.message };

    revalidatePath('/admin/expedientes');
    revalidatePath('/dashboard/mi-proceso');
    return { ok: true as const };
  });
}

export async function updateJourneyInfoAction(
  journeyId: string,
  data: {
    position?: string;
    employer_company?: string;
    company_id?: string | null;
    salary?: number | null;
    destination_city?: string;
    start_date?: string | null;
    notes?: string;
  }
) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();

    const { error } = await supabase
      .from('candidate_journey')
      .update(data)
      .eq('id', journeyId);

    if (error) return { error: error.message };

    revalidatePath('/admin/expedientes');
    revalidatePath('/admin/incorporaciones');
    revalidatePath('/dashboard/mi-proceso');
    return { ok: true as const };
  });
}

/**
 * Abre el expediente de un candidato: es la «conformidad». Desde ese momento
 * la base de datos retira sus otras candidaturas abiertas y no le deja
 * inscribirse en más ofertas mientras el expediente siga en curso (0024).
 */
export async function createJourneyAction(
  candidateId: string,
  datos: {
    company_id?: string | null;
    employer_company?: string | null;
    position?: string | null;
    destination_city?: string | null;
    salary?: number | null;
    start_date?: string | null;
  } = {}
) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();

    // Si viene la empresa enlazada, su nombre también queda escrito: las
    // pantallas y la búsqueda de siempre leen employer_company.
    let employer_company = datos.employer_company ?? null;
    if (datos.company_id && !employer_company) {
      const { data: empresa } = await supabase
        .from('companies')
        .select('name')
        .eq('id', datos.company_id)
        .maybeSingle();
      employer_company = empresa?.name ?? null;
    }

    const { data, error } = await supabase
      .from('candidate_journey')
      .insert({
        candidate_id: candidateId,
        company_id: datos.company_id ?? null,
        employer_company,
        position: datos.position ?? null,
        destination_city: datos.destination_city ?? null,
        salary: datos.salary ?? null,
        start_date: datos.start_date ?? new Date().toISOString().slice(0, 10),
      })
      .select('id')
      .single();

    if (error) {
      if (error.message.includes('duplicate')) return { error: 'Este candidato ya tiene un expediente' };
      return { error: error.message };
    }

    revalidatePath('/admin/expedientes');
    revalidatePath('/admin/solicitudes');
    return { ok: true as const, id: data.id as string };
  });
}

// ============ DATOS DEL CANDIDATO ============

/**
 * El equipo corrige o completa los datos del candidato desde su expediente:
 * al validar la documentación aparecen datos que el candidato no rellenó.
 */
export async function actualizarDatosCandidatoAction(
  journeyId: string,
  datos: {
    full_name?: string | null;
    email?: string | null;
    phone?: string | null;
    country_of_origin?: string | null;
    document_type?: string | null;
    document_number?: string | null;
    date_of_birth?: string | null;
  }
) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();

    const { data: journey } = await supabase
      .from('candidate_journey')
      .select('candidate_id')
      .eq('id', journeyId)
      .maybeSingle();
    if (!journey) return { error: 'Expediente no encontrado' };

    const t = (v: string | null | undefined) => (typeof v === 'string' ? v.trim() || null : null);
    const limpio = {
      full_name: t(datos.full_name),
      email: t(datos.email),
      phone: t(datos.phone),
      country_of_origin: t(datos.country_of_origin),
      document_type: t(datos.document_type),
      document_number: t(datos.document_number),
      date_of_birth: t(datos.date_of_birth),
    };
    if (!limpio.full_name) return { error: 'El nombre no puede quedar vacío' };

    const { error } = await supabase.from('candidates').update(limpio).eq('id', journey.candidate_id);
    if (error) return { error: error.message };

    revalidatePath(`/admin/expedientes/${journeyId}`);
    revalidatePath('/admin/expedientes');
    return { ok: true as const };
  });
}

// ============ DOCUMENTOS ============

/**
 * Guarda un documento ya subido desde el navegador al bucket privado
 * «expedientes» (ver lib/storage/subir-cliente.ts).
 */
export async function registrarDocumentoAction(data: {
  journey_id: string;
  doc_type: string;
  file_path: string;
  file_name: string;
  file_type?: string;
  file_size?: number;
  notes?: string;
}) {
  return safeAction(async () => {
    const { user, supabase } = await requireAdmin();

    if (!TIPOS_DOCUMENTO_EXPEDIENTE.some((t) => t.key === data.doc_type)) {
      return { error: 'Tipo de documento no válido' };
    }
    // La ruta tiene que estar dentro de la carpeta de este expediente.
    if (!data.file_path.startsWith(`${data.journey_id}/`)) return { error: 'Ruta de archivo no válida' };

    const { error } = await supabase.from('expediente_documents').insert({
      journey_id: data.journey_id,
      doc_type: data.doc_type,
      file_path: data.file_path,
      file_name: data.file_name,
      file_type: data.file_type ?? null,
      file_size: data.file_size ?? null,
      notes: data.notes?.trim() || null,
      uploaded_by: user.id,
    });
    if (error) {
      await borrarPrivado(supabase, 'expedientes', data.file_path);
      return { error: error.message };
    }

    revalidatePath(`/admin/expedientes/${data.journey_id}`);
    return { ok: true as const };
  });
}

export async function borrarDocumentoAction(documentId: string) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();

    const { data: doc } = await supabase
      .from('expediente_documents')
      .select('journey_id, file_path')
      .eq('id', documentId)
      .maybeSingle();
    if (!doc) return { error: 'Documento no encontrado' };

    const { error } = await supabase.from('expediente_documents').delete().eq('id', documentId);
    if (error) return { error: error.message };
    await borrarPrivado(supabase, 'expedientes', doc.file_path);

    revalidatePath(`/admin/expedientes/${doc.journey_id}`);
    return { ok: true as const };
  });
}

// ============ PAYMENTS ============

export async function createPaymentAction(data: {
  journey_id: string;
  concept: PaymentConcept;
  description?: string;
  amount: number;
  currency?: string;
  status?: PaymentStatus;
  due_date?: string | null;
  payment_method?: string;
  reference_number?: string;
}) {
  return safeAction(async () => {
    const { user, supabase } = await requireAdmin();

    const { error } = await supabase
      .from('expediente_payments')
      .insert({ ...data, created_by: user.id });

    if (error) return { error: error.message };

    revalidatePath('/admin/expedientes');
    return { ok: true as const };
  });
}

export async function updatePaymentStatusAction(
  paymentId: string,
  status: PaymentStatus,
  paidAt?: string
) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();

    const paidAtValue = status === 'completado' && !paidAt
      ? new Date().toISOString()
      : paidAt ?? undefined;

    const { error } = await supabase
      .from('expediente_payments')
      .update({
        status,
        ...(paidAtValue ? { paid_at: paidAtValue } : {}),
      })
      .eq('id', paymentId);

    if (error) return { error: error.message };

    revalidatePath('/admin/expedientes');
    return { ok: true as const };
  });
}

export async function deletePaymentAction(paymentId: string) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();
    const { error } = await supabase
      .from('expediente_payments')
      .delete()
      .eq('id', paymentId);
    if (error) return { error: error.message };

    revalidatePath('/admin/expedientes');
    return { ok: true as const };
  });
}

// ============ OBSERVATIONS ============

export async function createObservationAction(data: {
  journey_id: string;
  category: ObservationCategory;
  body: string;
  is_pinned?: boolean;
}) {
  return safeAction(async () => {
    const { user, supabase } = await requireAdmin();

    const { error } = await supabase
      .from('expediente_observations')
      .insert({ ...data, created_by: user.id });

    if (error) return { error: error.message };

    revalidatePath('/admin/expedientes');
    return { ok: true as const };
  });
}

export async function deleteObservationAction(observationId: string) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();
    const { error } = await supabase
      .from('expediente_observations')
      .delete()
      .eq('id', observationId);
    if (error) return { error: error.message };

    revalidatePath('/admin/expedientes');
    return { ok: true as const };
  });
}

export async function toggleObservationPinAction(observationId: string, isPinned: boolean) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();
    const { error } = await supabase
      .from('expediente_observations')
      .update({ is_pinned: isPinned })
      .eq('id', observationId);
    if (error) return { error: error.message };

    revalidatePath('/admin/expedientes');
    return { ok: true as const };
  });
}

// ============ RECEIPTS ============

export async function createReceiptAction(data: {
  journey_id: string;
  payment_id?: string;
  file_name: string;
  file_url: string;
  file_type?: string;
  file_size?: number;
  description?: string;
}) {
  return safeAction(async () => {
    const { user, supabase } = await requireAdmin();

    const { error } = await supabase
      .from('expediente_receipts')
      .insert({ ...data, uploaded_by: user.id });

    if (error) return { error: error.message };

    revalidatePath('/admin/expedientes');
    return { ok: true as const };
  });
}

export async function deleteReceiptAction(receiptId: string) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();
    const { data: recibo } = await supabase
      .from('expediente_receipts')
      .select('file_url')
      .eq('id', receiptId)
      .maybeSingle();
    const { error } = await supabase
      .from('expediente_receipts')
      .delete()
      .eq('id', receiptId);
    if (error) return { error: error.message };
    await borrarPrivado(supabase, 'expedientes', recibo?.file_url);

    revalidatePath('/admin/expedientes');
    return { ok: true as const };
  });
}

/**
 * Cierra un expediente y deja escrito cómo acabó.
 *
 * ES LA PIEZA QUE HACE POSIBLE LA MÉTRICA. Hasta ahora un proceso que no
 * llegaba a término simplemente dejaba de moverse, y desde fuera un expediente
 * abandonado y uno lento se veían igual: los dos parados en la misma etapa.
 * Sin distinguirlos no se puede medir en qué paso se sale la gente, ni la tasa
 * de éxito, ni contar reposiciones.
 *
 * Se guarda la etapa en la que estaba al cerrarse, y esa foto es la que
 * alimenta el embudo. No se deduce después del histórico de cambios, porque
 * ese histórico solo existe si alguien fue moviendo las etapas una a una.
 */
export async function cerrarExpedienteAction(
  journeyId: string,
  desenlace: 'incorporado' | 'cerrado',
  motivo?: string,
  nota?: string
) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();

    const { data: actual } = await supabase
      .from('candidate_journey')
      .select('current_stage')
      .eq('id', journeyId)
      .maybeSingle<{ current_stage: string }>();

    const { error } = await supabase
      .from('candidate_journey')
      .update({
        outcome: desenlace,
        closed_at: new Date().toISOString(),
        // La etapa solo tiene sentido cuando el proceso se trunca: en un
        // incorporado el recorrido se completó y no hay "dónde se salió".
        closed_stage: desenlace === 'cerrado' ? (actual?.current_stage ?? null) : null,
        close_reason: desenlace === 'cerrado' ? (motivo ?? 'otro') : null,
        close_note: desenlace === 'cerrado' ? (nota?.trim() || null) : null,
      } as never)
      .eq('id', journeyId);

    if (error) return { error: error.message };

    revalidatePath('/admin/expedientes');
    revalidatePath(`/admin/expedientes/${journeyId}`);
    revalidatePath('/admin/metricas');
    revalidatePath('/dashboard/mi-proceso');
    return { ok: true as const };
  });
}

/** Deshace un cierre: el proceso vuelve a estar vivo y sale de las cifras. */
export async function reabrirExpedienteAction(journeyId: string) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();

    const { error } = await supabase
      .from('candidate_journey')
      .update({
        outcome: 'en_curso',
        closed_at: null,
        closed_stage: null,
        close_reason: null,
        close_note: null,
      } as never)
      .eq('id', journeyId);

    if (error) return { error: error.message };

    revalidatePath('/admin/expedientes');
    revalidatePath(`/admin/expedientes/${journeyId}`);
    revalidatePath('/admin/metricas');
    return { ok: true as const };
  });
}
