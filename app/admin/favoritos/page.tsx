import { Heart } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { getEmployerFavorites } from '@/lib/db/queries';
import { ProfileCard } from '@/components/public/profile-card';
import { EmptyState } from '@/components/ui/empty-state';
import Link from 'next/link';
import { cargarSituaciones } from '@/lib/db/historial-candidato';

export const metadata = { title: 'Favoritos' };

export default async function FavoritosPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const rows = await getEmployerFavorites(user!.id).catch(() => []);
  // Si el favorito ya está en un proceso, se dice en la tarjeta (punto 13).
  const situaciones = await cargarSituaciones(rows.map((r) => r.candidate.id as string));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Favoritos</h1>
        <p className="mt-1 text-sm text-zinc-500">Candidatos que has guardado.</p>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="Aún no tienes favoritos"
          description="Cuando guardes un candidato aparecerá aquí."
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((r) => {
            const s = situaciones.get(r.candidate.id as string);
            const exp = s?.expediente;
            return (
              <div key={r.candidate.id} className="flex flex-col gap-2">
                <ProfileCard profile={r.candidate} />
                <div className="flex flex-wrap items-center gap-1.5 px-1 text-xs">
                  {exp ? (
                    <Link
                      href={`/admin/expedientes/${exp.id}`}
                      className="rounded-full bg-primary-soft px-2 py-0.5 font-medium text-primary hover:underline"
                    >
                      {exp.outcome === 'en_curso'
                        ? `Expediente: ${exp.numero}. ${exp.etapa}`
                        : exp.outcome === 'incorporado'
                          ? 'Incorporado'
                          : 'Expediente cerrado'}
                    </Link>
                  ) : null}
                  {s && s.procesos > 0 && (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
                      {s.procesos} proceso{s.procesos === 1 ? '' : 's'} de selección
                    </span>
                  )}
                  {s && s.candidaturasAbiertas > 0 && (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
                      {s.candidaturasAbiertas} candidatura{s.candidaturasAbiertas === 1 ? '' : 's'} abierta
                      {s.candidaturasAbiertas === 1 ? '' : 's'}
                    </span>
                  )}
                  {!s && <span className="text-muted-foreground">Sin procesos</span>}
                  <Link
                    href={`/admin/candidatos/${r.candidate.slug}`}
                    className="ml-auto font-medium text-primary hover:underline"
                  >
                    Ver historial
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
