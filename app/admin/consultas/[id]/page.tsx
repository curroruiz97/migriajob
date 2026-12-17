import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Mail, MessageCircle, Phone } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { Badge } from '@/components/ui/badge';
import { enlaceWhatsApp, MERCADO_CONSULTA, ROL_CONSULTA } from '@/lib/consultas';
import { ConsultaAcciones } from '../consulta-acciones';

export const metadata = { title: 'Consulta' };

export default async function ConsultaDetallePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: c } = await supabase.from('contact_requests').select('*').eq('id', id).maybeSingle();
  if (!c) notFound();

  // Quién la atendió, si alguien.
  let atendidaPor: string | null = null;
  if (c.handled_by) {
    const { data } = await supabase.from('profiles').select('full_name').eq('id', c.handled_by).maybeSingle();
    atendidaPor = data?.full_name ?? null;
  }

  // ¿Ya está en la plataforma? Por correo, como candidato.
  const { data: candidato } = await supabase
    .from('candidates')
    .select('id, full_name')
    .ilike('email', c.email)
    .limit(1)
    .maybeSingle();

  const saludo = `Hola ${c.name.split(' ')[0]}, te escribimos de Talnet por tu consulta.`;
  const wa = enlaceWhatsApp(c.phone, saludo);
  const asunto = encodeURIComponent('Tu consulta a Talnet');
  const cuerpo = encodeURIComponent(`${saludo}\n\n`);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        href="/admin/consultas"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Consultas
      </Link>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold text-foreground">{c.name}</h1>
          <Badge variant="soft">{ROL_CONSULTA[c.role] ?? c.role}</Badge>
          {c.market && <Badge variant="soft">{MERCADO_CONSULTA[c.market] ?? c.market}</Badge>}
          {c.is_spam && <Badge variant="destructive">Spam</Badge>}
          {c.handled && <Badge variant="success">Atendida</Badge>}
        </div>
        <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          {c.company && (
            <div>
              <dt className="inline text-muted-foreground">Empresa: </dt>
              <dd className="inline text-foreground">{c.company}</dd>
            </div>
          )}
          {c.sector && (
            <div>
              <dt className="inline text-muted-foreground">Sector: </dt>
              <dd className="inline text-foreground">{c.sector}</dd>
            </div>
          )}
          <div>
            <dt className="inline text-muted-foreground">Correo: </dt>
            <dd className="inline text-foreground">{c.email}</dd>
          </div>
          {c.phone && (
            <div>
              <dt className="inline text-muted-foreground">Teléfono: </dt>
              <dd className="inline text-foreground">{c.phone}</dd>
            </div>
          )}
          <div>
            <dt className="inline text-muted-foreground">Recibida: </dt>
            <dd className="inline text-foreground">{new Date(c.created_at).toLocaleString('es-ES')}</dd>
          </div>
          {c.source_path && (
            <div>
              <dt className="inline text-muted-foreground">Desde: </dt>
              <dd className="inline text-foreground">{c.source_path}</dd>
            </div>
          )}
          {c.handled && c.handled_at && (
            <div className="sm:col-span-2">
              <dt className="inline text-muted-foreground">Atendida: </dt>
              <dd className="inline text-foreground">
                {new Date(c.handled_at).toLocaleString('es-ES')}
                {atendidaPor ? ` por ${atendidaPor}` : ''}
              </dd>
            </div>
          )}
        </dl>
        {candidato && (
          <p className="mt-3 text-sm">
            Ya está registrado como candidato:{' '}
            <Link href={`/admin/candidatos/${candidato.id}`} className="font-medium text-primary hover:underline">
              {candidato.full_name}
            </Link>
          </p>
        )}

        <div className="mt-4 whitespace-pre-wrap rounded-xl bg-muted/50 p-4 text-sm text-foreground">{c.message}</div>

        <div className="mt-4 flex flex-wrap gap-2">
          <a
            href={`mailto:${c.email}?subject=${asunto}&body=${cuerpo}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Mail className="h-4 w-4" /> Responder por correo
          </a>
          {wa && (
            <a
              href={wa}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-2 text-sm font-medium text-white hover:opacity-90"
            >
              <MessageCircle className="h-4 w-4" /> WhatsApp
            </a>
          )}
          {c.phone && (
            <a
              href={`tel:${c.phone.replace(/\s/g, '')}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
            >
              <Phone className="h-4 w-4" /> Llamar
            </a>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <ConsultaAcciones id={c.id} handled={c.handled} isSpam={c.is_spam} notes={c.notes} />
      </section>
    </div>
  );
}
