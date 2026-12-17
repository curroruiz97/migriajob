'use server';

import { createAdminClient } from '@/lib/supabase/admin';
import { z } from 'zod';
import { createNotification } from '@/lib/notifications/create';

/**
 * Recogida de las consultas de /contacto.
 *
 * Sustituye al `action="mailto:"` que tenía el formulario, que no enviaba nada
 * a ningún sitio: abría el cliente de correo del visitante, y Chrome avisaba
 * antes de "formulario no seguro". Ver la migración 0021.
 *
 * Se escribe con la clave de servicio, no con la del visitante: quien rellena
 * el formulario no tiene sesión, y dejar la tabla abierta a la clave pública
 * sería invitar a que la llenen por API sin pasar por esta validación.
 */

const CORREO_EQUIPO = 'hola@migriajob.com';

const esquema = z.object({
  name: z.string().trim().min(2, 'Dinos tu nombre.').max(120),
  email: z.string().trim().email('Ese correo no parece válido.').max(200),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  role: z.enum(['company', 'candidate', 'partner', 'other'], {
    message: 'Dinos si escribes como empresa o como candidato.',
  }),
  company: z.string().trim().max(160).optional().or(z.literal('')),
  sector: z.string().trim().max(60).optional().or(z.literal('')),
  message: z.string().trim().min(10, 'Cuéntanos un poco más, con una línea no podemos ayudarte.').max(4000),
  market: z.enum(['es', 'pe']).optional(),
  source_path: z.string().trim().max(120).regex(/^\/[a-z0-9\-/]*$/).optional(),
});

export type EstadoContacto = { ok?: true; error?: string };



export async function enviarConsultaAction(
  _prev: EstadoContacto,
  formData: FormData
): Promise<EstadoContacto> {
  // Trampa para robots: un campo que un humano no ve y por tanto no rellena.
  // Si viene con algo, se responde que todo ha ido bien y no se guarda nada;
  // decirle a un bot que ha fallado solo le enseña a intentarlo mejor.
  if ((formData.get('website') as string)?.length) return { ok: true };

  const parsed = esquema.safeParse({
    name: formData.get('name'),
    email: formData.get('email'),
    phone: formData.get('phone') ?? '',
    role: formData.get('role'),
    company: formData.get('company') ?? '',
    sector: formData.get('sector') ?? '',
    message: formData.get('message'),
    market: formData.get('market') || undefined,
    source_path: formData.get('source_path') || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Revisa los datos del formulario.' };
  }

  const supabase = createAdminClient();
  if (!supabase) {
    console.error('[contacto] falta SUPABASE_SERVICE_ROLE_KEY');
    return { error: `No hemos podido registrar tu consulta. Escríbenos a ${CORREO_EQUIPO} y la atendemos igual.` };
  }

  const fila: {
    name: string;
    email: string;
    phone: string | null;
    role: string;
    company: string | null;
    sector: string | null;
    message: string;
    source_path: string;
    market?: string;
  } = {
    name: parsed.data.name,
    email: parsed.data.email,
    phone: parsed.data.phone || null,
    role: parsed.data.role,
    company: parsed.data.company || null,
    sector: parsed.data.sector || null,
    message: parsed.data.message,
    source_path: parsed.data.source_path ?? '/contacto',
  };
  const guardar = (conMercado: boolean) =>
    supabase
      .from('contact_requests')
      .insert(conMercado && parsed.data.market ? { ...fila, market: parsed.data.market } : { ...fila })
      .select('id')
      .single<{ id: string }>();

  let { data: consulta, error } = await guardar(true);
  // Si la columna «market» aún no existe (migración 0024 sin aplicar), la
  // consulta se guarda igual sin el mercado: no se pierde el contacto.
  if (error && parsed.data.market && error.message.includes('market')) {
    ({ data: consulta, error } = await guardar(false));
  }

  if (error || !consulta) {
    // El caso más probable aquí es que la migración 0021 no se haya ejecutado
    // todavía. No dejamos al visitante sin salida: le damos el correo.
    console.error('[contacto] no se pudo guardar la consulta:', error?.message);
    return { error: `No hemos podido registrar tu consulta. Escríbenos a ${CORREO_EQUIPO} y la atendemos igual.` };
  }

  // El aviso al equipo es cortesía, no la fuente de verdad: la consulta ya está
  // guardada. Si esto falla, el lead no se pierde.
  try {
    const { data: admins } = await supabase.from('profiles').select('id').eq('role', 'admin');
    const quien = parsed.data.company ? `${parsed.data.name} (${parsed.data.company})` : parsed.data.name;
    const resumen = parsed.data.message.slice(0, 140);

    await Promise.all(
      (admins ?? []).map((a: { id: string }) =>
        createNotification({
          supabase,
          userId: a.id,
          type: 'system',
          payload: {
            message: `Nueva consulta de ${quien}: ${resumen}`,
            contact_request_id: consulta.id,
            email: parsed.data.email,
            role: parsed.data.role,
            link: `/admin/consultas/${consulta.id}`,
          },
          push: {
            title: 'Nueva consulta en MigriaJob',
            body: `${quien} — ${resumen}`,
            link: `/admin/consultas/${consulta.id}`,
          },
        })
      )
    );
  } catch (err) {
    console.warn('[contacto] consulta guardada, aviso al equipo fallido:', err);
  }

  return { ok: true };
}
