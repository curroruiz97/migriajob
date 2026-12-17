import Link from 'next/link';
import { ChevronRight, Inbox } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { createClient } from '@/lib/supabase/server';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/utils';
import { MERCADO_CONSULTA, ROL_CONSULTA } from '@/lib/consultas';

export const metadata = { title: 'Consultas' };

type Filtros = { estado?: string; rol?: string; mercado?: string };

/**
 * Consultas llegadas por el formulario de contacto: quién escribe, para qué
 * y si ya se ha atendido. Antes solo existían como notificación sin detalle.
 */
export default async function ConsultasPage({ searchParams }: { searchParams: Promise<Filtros> }) {
  const f = await searchParams;
  const estado = f.estado ?? 'pendientes';
  const supabase = await createClient();

  let q = supabase
    .from('contact_requests')
    .select('id, name, email, phone, role, company, message, handled, is_spam, market, created_at')
    .order('created_at', { ascending: false })
    .limit(300);
  if (estado === 'pendientes') q = q.eq('handled', false).eq('is_spam', false);
  else if (estado === 'atendidas') q = q.eq('handled', true).eq('is_spam', false);
  else if (estado === 'spam') q = q.eq('is_spam', true);
  if (f.rol) q = q.eq('role', f.rol);
  if (f.mercado) q = q.eq('market', f.mercado);
  const { data: consultas } = await q;

  const enlace = (cambio: Partial<Filtros>) => {
    const p = new URLSearchParams();
    const todo = { estado, rol: f.rol, mercado: f.mercado, ...cambio };
    for (const [k, v] of Object.entries(todo)) if (v) p.set(k, v);
    return `/admin/consultas?${p.toString()}`;
  };
  const pestaña = (activa: boolean) =>
    cn(
      'rounded-full px-3 py-1 text-xs font-medium',
      activa ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/70'
    );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Consultas</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Lo que llega por el formulario de contacto: empresas que piden servicios y candidatos que preguntan.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {[
          ['pendientes', 'Pendientes'],
          ['atendidas', 'Atendidas'],
          ['spam', 'Spam'],
          ['todas', 'Todas'],
        ].map(([k, l]) => (
          <Link key={k} href={enlace({ estado: k })} className={pestaña(estado === k)}>
            {l}
          </Link>
        ))}
        <span className="mx-1 h-4 w-px bg-border" />
        <Link href={enlace({ rol: undefined })} className={pestaña(!f.rol)}>
          Todos
        </Link>
        {Object.entries(ROL_CONSULTA).map(([k, l]) => (
          <Link key={k} href={enlace({ rol: k })} className={pestaña(f.rol === k)}>
            {l}
          </Link>
        ))}
        <span className="mx-1 h-4 w-px bg-border" />
        {Object.entries(MERCADO_CONSULTA).map(([k, l]) => (
          <Link
            key={k}
            href={enlace({ mercado: f.mercado === k ? undefined : k })}
            className={pestaña(f.mercado === k)}
          >
            {l}
          </Link>
        ))}
      </div>

      {(consultas ?? []).length === 0 ? (
        <EmptyState icon={Inbox} title="Nada por aquí" description="No hay consultas con estos filtros." />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
          {(consultas ?? []).map((c) => (
            <li key={c.id}>
              <Link href={`/admin/consultas/${c.id}`} className="flex items-start gap-3 px-4 py-3 hover:bg-muted/40">
                <div
                  className={cn(
                    'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                    c.handled || c.is_spam ? 'bg-muted-foreground/30' : 'bg-primary'
                  )}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">
                      {c.name}
                      {c.company ? ` · ${c.company}` : ''}
                    </span>
                    <Badge variant="soft">{ROL_CONSULTA[c.role] ?? c.role}</Badge>
                    {c.market && <Badge variant="soft">{MERCADO_CONSULTA[c.market] ?? c.market}</Badge>}
                    {c.is_spam && <Badge variant="destructive">Spam</Badge>}
                    {c.handled && !c.is_spam && <Badge variant="success">Atendida</Badge>}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{c.message}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {formatDistanceToNow(new Date(c.created_at), { locale: es, addSuffix: true })}
                  </p>
                </div>
                <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
