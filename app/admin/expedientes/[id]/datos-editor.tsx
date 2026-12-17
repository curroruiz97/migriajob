'use client';

import { useState, useTransition } from 'react';
import { Pencil, X } from 'lucide-react';
import { actualizarDatosCandidatoAction, updateJourneyInfoAction } from '../actions';

const campo =
  'mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none';

type Empresa = { id: string; name: string };

/**
 * Edición de los datos del candidato y de la oferta desde el expediente.
 * Al validar la documentación siempre aparece algo que el candidato no
 * rellenó, y el equipo tiene que poder completarlo sin pedírselo.
 */
export function EditarCandidatoButton({
  journeyId,
  candidato,
}: {
  journeyId: string;
  candidato: {
    full_name: string | null;
    email: string | null;
    phone: string | null;
    country_of_origin: string | null;
    document_type: string | null;
    document_number: string | null;
    date_of_birth: string | null;
  };
}) {
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const v = (k: string) => (fd.get(k) as string) ?? '';
    setError(null);
    startTransition(async () => {
      const res = await actualizarDatosCandidatoAction(journeyId, {
        full_name: v('full_name'),
        email: v('email'),
        phone: v('phone'),
        country_of_origin: v('country_of_origin'),
        document_type: v('document_type'),
        document_number: v('document_number'),
        date_of_birth: v('date_of_birth') || null,
      });
      if (res && 'error' in res) setError(res.error ?? 'Algo ha fallado.');
      else setAbierto(false);
    });
  }

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <Pencil className="h-3 w-3" /> Editar
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={guardar} className="w-full max-w-lg space-y-3 rounded-xl border border-border bg-surface p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold">Datos del candidato</h3>
          <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-muted-foreground sm:col-span-2">
            Nombre completo *
            <input name="full_name" required defaultValue={candidato.full_name ?? ''} className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Email
            <input name="email" type="email" defaultValue={candidato.email ?? ''} className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Teléfono
            <input name="phone" defaultValue={candidato.phone ?? ''} className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            País de origen
            <input name="country_of_origin" defaultValue={candidato.country_of_origin ?? ''} className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Fecha de nacimiento
            <input name="date_of_birth" type="date" defaultValue={candidato.date_of_birth ?? ''} className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Tipo de documento
            <input name="document_type" placeholder="DNI, pasaporte, NIE…" defaultValue={candidato.document_type ?? ''} className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Número de documento
            <input name="document_number" defaultValue={candidato.document_number ?? ''} className={campo} />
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
            {isPending ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function EditarOfertaButton({
  journeyId,
  oferta,
  empresas,
}: {
  journeyId: string;
  oferta: {
    position: string | null;
    employer_company: string | null;
    company_id: string | null;
    destination_city: string | null;
    salary: number | null;
    start_date: string | null;
  };
  empresas: Empresa[];
}) {
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const v = (k: string) => ((fd.get(k) as string) ?? '').trim();
    const companyId = v('company_id') || null;
    const empresa = empresas.find((x) => x.id === companyId);
    setError(null);
    startTransition(async () => {
      const res = await updateJourneyInfoAction(journeyId, {
        position: v('position'),
        company_id: companyId,
        // Si se enlaza una empresa con cuenta, su nombre manda; si no, el texto.
        employer_company: empresa?.name ?? v('employer_company'),
        destination_city: v('destination_city'),
        salary: v('salary') ? Number(v('salary')) : null,
        start_date: v('start_date') || null,
      });
      if (res && 'error' in res) setError(res.error ?? 'Algo ha fallado.');
      else setAbierto(false);
    });
  }

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <Pencil className="h-3 w-3" /> Editar
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={guardar} className="w-full max-w-lg space-y-3 rounded-xl border border-border bg-surface p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold">Oferta y empresa</h3>
          <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-muted-foreground sm:col-span-2">
            Empresa cliente con cuenta
            <select name="company_id" defaultValue={oferta.company_id ?? ''} className={campo}>
              <option value="">— Sin enlazar —</option>
              {empresas.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
            <span className="mt-1 block font-normal">
              Enlazada, la empresa ve en su panel la etapa de este candidato y recibe un aviso con cada avance.
            </span>
          </label>
          <label className="text-xs font-medium text-muted-foreground sm:col-span-2">
            Nombre de la empresa (si no tiene cuenta)
            <input name="employer_company" defaultValue={oferta.employer_company ?? ''} className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Puesto
            <input name="position" defaultValue={oferta.position ?? ''} className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Ciudad destino
            <input name="destination_city" defaultValue={oferta.destination_city ?? ''} className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Salario anual (€)
            <input name="salary" type="number" min="0" defaultValue={oferta.salary ?? ''} className={campo} />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Inicio de gestión
            <input name="start_date" type="date" defaultValue={oferta.start_date ?? ''} className={campo} />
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
            {isPending ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
    </div>
  );
}
