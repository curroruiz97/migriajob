'use server';

import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { safeAction } from '@/lib/actions/safe';
import { borrarPrivado } from '@/lib/storage/privado';
import { createNotification } from '@/lib/notifications/create';

async function requireAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('No autenticado');
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'admin') throw new Error('Acceso denegado');
  return { user, supabase };
}

/** Contraseña inicial legible para dictarla o pegarla: sin 0/O ni 1/l. */
function generarClave(): string {
  const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = randomBytes(12);
  let clave = '';
  for (const b of bytes) clave += alfabeto[b % alfabeto.length];
  return `${clave.slice(0, 4)}-${clave.slice(4, 8)}-${clave.slice(8, 12)}`;
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'empresa'
  );
}

async function avisarEmpresa(companyId: string, mensaje: string, link: string) {
  const admin = createAdminClient();
  if (!admin) return;
  const { data: empresa } = await admin.from('companies').select('owner_id').eq('id', companyId).maybeSingle();
  if (!empresa?.owner_id) return;
  await createNotification({
    supabase: admin,
    userId: empresa.owner_id as string,
    type: 'system',
    payload: { message: mensaje, link },
    push: { title: 'Talnet', body: mensaje, link },
  }).catch(() => undefined);
}

// ============ ALTA DE EMPRESA CLIENTE ============

export type EstadoAltaEmpresa = {
  error?: string;
  ok?: true;
  credenciales?: { email: string; clave: string; empresaId: string };
};

/**
 * Da de alta a una empresa cliente con su cuenta de acceso.
 *
 * Al recibir el requerimiento, el equipo crea la cuenta y le entrega las
 * credenciales: la empresa no se registra sola. Hace falta la clave de
 * servicio porque se crea un usuario de autenticación para otra persona.
 * La contraseña se enseña una sola vez; si se pierde, se genera otra.
 */
export async function crearEmpresaClienteAction(
  _prev: EstadoAltaEmpresa,
  formData: FormData
): Promise<EstadoAltaEmpresa> {
  const res = await safeAction(async (): Promise<EstadoAltaEmpresa> => {
    await requireAdmin();
    const admin = createAdminClient();
    if (!admin) return { error: 'Falta la clave de servicio en el servidor.' };

    const v = (k: string) => String(formData.get(k) ?? '').trim();
    const nombre = v('name');
    const email = v('email').toLowerCase();
    const contacto = v('contact_name');
    if (nombre.length < 2) return { error: 'Escribe el nombre de la empresa.' };
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: 'El correo no parece válido.' };

    const clave = generarClave();
    const { data: creado, error: errAuth } = await admin.auth.admin.createUser({
      email,
      password: clave,
      email_confirm: true,
      user_metadata: { role: 'employer', full_name: contacto || nombre },
    });
    if (errAuth || !creado.user) {
      if (errAuth?.message.toLowerCase().includes('already')) {
        return { error: 'Ya hay una cuenta con ese correo. Usa otro o busca la empresa en la lista.' };
      }
      return { error: `No se pudo crear la cuenta: ${errAuth?.message ?? 'error desconocido'}` };
    }
    const userId = creado.user.id;

    // El perfil lo crea un trigger; por si acaso, se asegura el rol de empresa.
    await admin.from('profiles').update({ role: 'employer', full_name: contacto || nombre }).eq('id', userId);

    let slug = slugify(nombre);
    const { data: choque } = await admin.from('companies').select('id').eq('slug', slug).maybeSingle();
    if (choque) slug = `${slug}-${userId.slice(0, 6)}`;

    const { data: empresa, error: errEmpresa } = await admin
      .from('companies')
      .insert({
        owner_id: userId,
        slug,
        name: nombre,
        industry: v('industry') || null,
        location: v('location') || null,
        website: v('website') || null,
      })
      .select('id')
      .single();
    if (errEmpresa || !empresa) {
      // Sin empresa la cuenta no sirve: se deshace para poder repetir el alta.
      await admin.auth.admin.deleteUser(userId);
      return { error: `No se pudo crear la empresa: ${errEmpresa?.message ?? 'error desconocido'}` };
    }

    revalidatePath('/admin/empresas');
    return { ok: true, credenciales: { email, clave, empresaId: empresa.id as string } };
  });
  return res as EstadoAltaEmpresa;
}

/** Genera una contraseña nueva para la cuenta de la empresa y la devuelve. */
export async function nuevaClaveEmpresaAction(companyId: string) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();
    const admin = createAdminClient();
    if (!admin) return { error: 'Falta la clave de servicio en el servidor.' };

    const { data: empresa } = await supabase.from('companies').select('owner_id').eq('id', companyId).maybeSingle();
    if (!empresa?.owner_id) return { error: 'Empresa no encontrada' };

    const clave = generarClave();
    const { data: usuario, error } = await admin.auth.admin.updateUserById(empresa.owner_id as string, { password: clave });
    if (error) return { error: error.message };
    return { ok: true as const, email: usuario.user?.email ?? '', clave };
  });
}

// ============ SERVICIOS ============

export async function crearServicioAction(data: {
  company_id: string;
  concept: string;
  description?: string;
  amount: number;
  progress_pct?: number;
  started_at?: string | null;
}) {
  return safeAction(async () => {
    const { user, supabase } = await requireAdmin();
    if (!data.concept.trim()) return { error: 'Escribe el servicio contratado.' };
    const { error } = await supabase.from('company_services').insert({
      company_id: data.company_id,
      concept: data.concept.trim(),
      description: data.description?.trim() || null,
      amount: Number.isFinite(data.amount) ? data.amount : 0,
      progress_pct: Math.min(100, Math.max(0, Math.round(data.progress_pct ?? 0))),
      started_at: data.started_at || null,
      created_by: user.id,
    });
    if (error) return { error: error.message };
    revalidatePath(`/admin/empresas/${data.company_id}`);
    revalidatePath('/admin/facturacion');
    return { ok: true as const };
  });
}

export async function actualizarServicioAction(
  serviceId: string,
  cambios: { progress_pct?: number; status?: 'activo' | 'completado' | 'cancelado' }
) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();
    const update: { updated_at: string; progress_pct?: number; status?: string } = {
      updated_at: new Date().toISOString(),
    };
    if (cambios.progress_pct !== undefined) {
      update.progress_pct = Math.min(100, Math.max(0, Math.round(cambios.progress_pct)));
    }
    if (cambios.status) update.status = cambios.status;
    const { data, error } = await supabase
      .from('company_services')
      .update(update)
      .eq('id', serviceId)
      .select('company_id, concept, progress_pct')
      .single();
    if (error) return { error: error.message };
    if (cambios.progress_pct !== undefined) {
      await avisarEmpresa(
        data.company_id as string,
        `«${data.concept}» avanza al ${data.progress_pct} %`,
        '/admin/facturacion'
      );
    }
    revalidatePath(`/admin/empresas/${data.company_id}`);
    revalidatePath('/admin/facturacion');
    return { ok: true as const };
  });
}

export async function borrarServicioAction(serviceId: string) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase
      .from('company_services')
      .delete()
      .eq('id', serviceId)
      .select('company_id')
      .single();
    if (error) return { error: error.message };
    revalidatePath(`/admin/empresas/${data.company_id}`);
    return { ok: true as const };
  });
}

// ============ FACTURAS ============

export async function crearFacturaAction(data: {
  company_id: string;
  service_id?: string | null;
  number?: string;
  concept: string;
  issue_date?: string;
  due_date?: string | null;
  amount: number;
  file_path?: string | null;
  file_name?: string | null;
}) {
  return safeAction(async () => {
    const { user, supabase } = await requireAdmin();
    if (!data.concept.trim()) return { error: 'Escribe el concepto de la factura.' };
    if (!Number.isFinite(data.amount) || data.amount <= 0) return { error: 'El importe tiene que ser mayor que 0.' };
    if (data.file_path && !data.file_path.startsWith(`${data.company_id}/`)) return { error: 'Ruta de archivo no válida' };

    const { error } = await supabase.from('company_invoices').insert({
      company_id: data.company_id,
      service_id: data.service_id || null,
      number: data.number?.trim() || null,
      concept: data.concept.trim(),
      issue_date: data.issue_date || new Date().toISOString().slice(0, 10),
      due_date: data.due_date || null,
      amount: data.amount,
      file_path: data.file_path || null,
      file_name: data.file_name || null,
      created_by: user.id,
    });
    if (error) {
      await borrarPrivado(supabase, 'empresas', data.file_path);
      return { error: error.message };
    }
    await avisarEmpresa(data.company_id, `Nueva factura disponible: ${data.concept.trim()}`, '/admin/facturacion');
    revalidatePath(`/admin/empresas/${data.company_id}`);
    revalidatePath('/admin/facturacion');
    return { ok: true as const };
  });
}

export async function estadoFacturaAction(invoiceId: string, status: 'pendiente' | 'pagada' | 'anulada') {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase
      .from('company_invoices')
      .update({ status, paid_at: status === 'pagada' ? new Date().toISOString().slice(0, 10) : null })
      .eq('id', invoiceId)
      .select('company_id')
      .single();
    if (error) return { error: error.message };
    revalidatePath(`/admin/empresas/${data.company_id}`);
    revalidatePath('/admin/facturacion');
    return { ok: true as const };
  });
}

export async function borrarFacturaAction(invoiceId: string) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase
      .from('company_invoices')
      .delete()
      .eq('id', invoiceId)
      .select('company_id, file_path')
      .single();
    if (error) return { error: error.message };
    await borrarPrivado(supabase, 'empresas', data.file_path as string | null);
    revalidatePath(`/admin/empresas/${data.company_id}`);
    revalidatePath('/admin/facturacion');
    return { ok: true as const };
  });
}

// ============ DOCUMENTOS (contratos, acuerdos…) ============

export async function registrarDocumentoEmpresaAction(data: {
  company_id: string;
  service_id?: string | null;
  doc_type: 'contrato' | 'acuerdo' | 'propuesta' | 'otro';
  title: string;
  file_path: string;
  file_name: string;
  file_type?: string;
  file_size?: number;
}) {
  return safeAction(async () => {
    const { user, supabase } = await requireAdmin();
    if (!data.file_path.startsWith(`${data.company_id}/`)) return { error: 'Ruta de archivo no válida' };
    const { error } = await supabase.from('company_documents').insert({
      company_id: data.company_id,
      service_id: data.service_id || null,
      doc_type: data.doc_type,
      title: data.title.trim() || data.file_name,
      file_path: data.file_path,
      file_name: data.file_name,
      file_type: data.file_type ?? null,
      file_size: data.file_size ?? null,
      uploaded_by: user.id,
    });
    if (error) {
      await borrarPrivado(supabase, 'empresas', data.file_path);
      return { error: error.message };
    }
    await avisarEmpresa(data.company_id, `Nuevo documento: ${data.title.trim() || data.file_name}`, '/admin/facturacion');
    revalidatePath(`/admin/empresas/${data.company_id}`);
    revalidatePath('/admin/facturacion');
    return { ok: true as const };
  });
}

export async function borrarDocumentoEmpresaAction(documentId: string) {
  return safeAction(async () => {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase
      .from('company_documents')
      .delete()
      .eq('id', documentId)
      .select('company_id, file_path')
      .single();
    if (error) return { error: error.message };
    await borrarPrivado(supabase, 'empresas', data.file_path as string);
    revalidatePath(`/admin/empresas/${data.company_id}`);
    revalidatePath('/admin/facturacion');
    return { ok: true as const };
  });
}
