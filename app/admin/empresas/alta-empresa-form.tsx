'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import { Building2, Copy, Plus, X } from 'lucide-react';
import { crearEmpresaClienteAction, type EstadoAltaEmpresa } from './actions';

const campo =
  'mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none';

/**
 * Alta de empresa cliente con su cuenta. Al terminar enseña las credenciales
 * UNA vez, para entregárselas a la empresa.
 */
export function AltaEmpresaForm() {
  const [abierto, setAbierto] = useState(false);
  const [estado, accion, pendiente] = useActionState<EstadoAltaEmpresa, FormData>(crearEmpresaClienteAction, {});

  if (estado.credenciales) {
    const { email, clave, empresaId } = estado.credenciales;
    const web = typeof window !== 'undefined' ? `${window.location.origin}/login` : '/login';
    const texto = `Acceso a Talnet\nWeb: ${web}\nUsuario: ${email}\nContraseña: ${clave}`;
    return (
      <div className="space-y-3 rounded-xl border border-success/40 bg-success-soft/40 p-4">
        <p className="text-sm font-semibold text-foreground">Empresa creada. Estas son sus credenciales:</p>
        <pre className="whitespace-pre-wrap rounded-lg bg-surface p-3 font-mono text-sm">{texto}</pre>
        <p className="text-xs text-muted-foreground">
          Cópialas ahora: la contraseña no se vuelve a mostrar. Si se pierde, en la ficha de la empresa puedes generar otra.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(texto)}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium hover:bg-muted"
          >
            <Copy className="h-4 w-4" /> Copiar
          </button>
          <Link
            href={`/admin/empresas/${empresaId}`}
            className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
          >
            <Building2 className="h-4 w-4" /> Ir a la empresa
          </Link>
        </div>
      </div>
    );
  }

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
      >
        <Plus className="h-4 w-4" /> Nueva empresa cliente
      </button>
    );
  }

  return (
    <form action={accion} className="space-y-3 rounded-xl border border-primary/30 bg-surface p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Nueva empresa cliente</h2>
        <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium text-muted-foreground">
          Nombre de la empresa *
          <input name="name" required className={campo} />
        </label>
        <label className="text-xs font-medium text-muted-foreground">
          Correo de acceso *
          <input name="email" type="email" required className={campo} />
        </label>
        <label className="text-xs font-medium text-muted-foreground">
          Persona de contacto
          <input name="contact_name" className={campo} />
        </label>
        <label className="text-xs font-medium text-muted-foreground">
          Sector
          <input name="industry" className={campo} />
        </label>
        <label className="text-xs font-medium text-muted-foreground">
          Ubicación
          <input name="location" className={campo} />
        </label>
        <label className="text-xs font-medium text-muted-foreground">
          Web
          <input name="website" className={campo} />
        </label>
      </div>
      {estado.error && <p className="text-xs text-destructive">{estado.error}</p>}
      <button
        type="submit"
        disabled={pendiente}
        className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
      >
        {pendiente ? 'Creando…' : 'Crear empresa y su acceso'}
      </button>
    </form>
  );
}
