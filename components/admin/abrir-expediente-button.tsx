'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { FolderPlus, X } from 'lucide-react';
import { createJourneyAction } from '@/app/admin/expedientes/actions';

const campo =
  'mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none';

/**
 * Abre el expediente migratorio de un candidato (la «conformidad»). Al
 * abrirlo, sus otras candidaturas abiertas se retiran y no podrá inscribirse
 * en más ofertas mientras siga en curso.
 */
export function AbrirExpedienteButton({
  candidateId,
  empresas,
  sugerido,
}: {
  candidateId: string;
  empresas: Array<{ id: string; name: string }>;
  sugerido?: { company_id?: string | null; position?: string | null; destination_city?: string | null };
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function abrir(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const v = (k: string) => ((fd.get(k) as string) ?? '').trim();
    setError(null);
    startTransition(async () => {
      const res = await createJourneyAction(candidateId, {
        company_id: v('company_id') || null,
        employer_company: v('company_id') ? null : v('employer_company') || null,
        position: v('position') || null,
        destination_city: v('destination_city') || null,
        salary: v('salary') ? Number(v('salary')) : null,
      });
      if (res && 'error' in res) setError(res.error ?? 'Algo ha fallado.');
      else if (res && 'id' in res) router.push(`/admin/expedientes/${res.id}`);
    });
  }

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
      >
        <FolderPlus className="h-4 w-4" />
        Abrir expediente
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={abrir} className="w-full max-w-lg space-y-3 rounded-xl border border-border bg-surface p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold">Abrir expediente migratorio</h3>
          <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          Es la conformidad del candidato: sus otras candidaturas abiertas se retiran y no podrá inscribirse en más
          ofertas mientras el expediente siga en curso.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-muted-foreground sm:col-span-2">
            Empresa cliente con cuenta
            <select name="company_id" defaultValue={sugerido?.company_id ?? ''} className={campo}>
              <option value="">— Sin cuenta (escribir el nombre abajo) —</option>
              {empresas.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-muted-foreground sm:col-span-2">
            Nombre de la empresa (si no tiene cuenta)
            <input name="employer_company" className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Puesto
            <input name="position" defaultValue={sugerido?.position ?? ''} className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Ciudad destino
            <input name="destination_city" defaultValue={sugerido?.destination_city ?? ''} className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Salario anual (€)
            <input name="salary" type="number" min="0" className={campo} />
          </label>
        </div>
        {error && <p className="text-xs text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setAbierto(false)} className="rounded-lg px-3 py-2 text-sm hover:bg-muted">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {isPending ? 'Abriendo…' : 'Abrir expediente'}
          </button>
        </div>
      </form>
    </div>
  );
}
