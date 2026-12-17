'use client';

import { useState, useTransition } from 'react';
import { Ban, Loader2, Unlock } from 'lucide-react';
import { bloquearCandidatoAction, desbloquearCandidatoAction } from '@/app/admin/moderacion/actions';

export function BloquearCandidatoButton({
  candidateId,
  bloqueado,
  compacto = false,
}: {
  candidateId: string;
  bloqueado: boolean;
  compacto?: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [estado, setEstado] = useState(bloqueado);

  function alternar() {
    if (!estado) {
      const motivo = prompt('¿Por qué se bloquea este perfil? (lo verá solo el equipo)');
      if (motivo === null) return;
      startTransition(async () => {
        const res = await bloquearCandidatoAction(candidateId, motivo);
        if (res && 'error' in res) alert(res.error);
        else setEstado(true);
      });
    } else {
      if (!confirm('¿Desbloquear el perfil? Vuelve al catálogo y podrá inscribirse en ofertas.')) return;
      startTransition(async () => {
        const res = await desbloquearCandidatoAction(candidateId);
        if (res && 'error' in res) alert(res.error);
        else setEstado(false);
      });
    }
  }

  return (
    <button
      type="button"
      onClick={alternar}
      disabled={isPending}
      className={
        estado
          ? 'inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50'
          : 'inline-flex items-center gap-1.5 rounded-lg border border-destructive/40 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50'
      }
    >
      {isPending ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : estado ? (
        <Unlock className="h-3.5 w-3.5" />
      ) : (
        <Ban className="h-3.5 w-3.5" />
      )}
      {compacto ? (estado ? 'Desbloquear' : 'Bloquear') : estado ? 'Desbloquear perfil' : 'Bloquear perfil'}
    </button>
  );
}
