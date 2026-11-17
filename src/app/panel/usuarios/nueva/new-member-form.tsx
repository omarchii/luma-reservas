'use client';

import { Check } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { FormError } from '@/components/form-error';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ROLE_KEYS, ROLE_LABELS, type PermissionKey, type RoleKey } from '@/lib/permissions/catalog';
import { createMemberAction } from '../actions';

type CatalogEntry = { key: PermissionKey; label: string; description: string };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NETWORK_ERROR = 'No pudimos conectar. Revisa tu internet e intenta de nuevo.';

export function NewMemberForm({ templates, catalog }: { templates: Record<RoleKey, PermissionKey[]>; catalog: CatalogEntry[] }) {
  const router = useRouter();
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<RoleKey>('coach');
  const [perms, setPerms] = useState<Set<PermissionKey>>(new Set(templates.coach));
  const [errors, setErrors] = useState<{ name?: string; email?: string; form?: string }>({});
  const [pending, setPending] = useState(false);

  function chooseRole(r: RoleKey) {
    setRole(r);
    setPerms(new Set(templates[r])); // el rol solo precarga las casillas
  }
  function togglePerm(key: PermissionKey, on: boolean) {
    setPerms((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  }
  const nameError = () => (name.trim() ? undefined : 'Escribe su nombre.');
  const emailError = () => (EMAIL_RE.test(email.trim()) ? undefined : 'Revisa el correo, parece que le falta algo.');
  const validateName = () => setErrors((e) => ({ ...e, name: nameError() }));
  const validateEmail = () => setErrors((e) => ({ ...e, email: emailError() }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    const nErr = nameError();
    const eErr = emailError();
    if (nErr || eErr) {
      setErrors({ name: nErr, email: eErr });
      (nErr ? nameRef : emailRef).current?.focus();
      return;
    }
    setErrors({});
    setPending(true);
    try {
      const r = await createMemberAction({ name, email, role, permissions: [...perms] });
      if (!r.ok) {
        setPending(false);
        if (r.field === 'email') {
          setErrors({ email: r.message });
          emailRef.current?.focus();
        } else if (r.field === 'name') {
          setErrors({ name: r.message });
          nameRef.current?.focus();
        } else {
          setErrors({ form: r.message });
        }
        return;
      }
      if (r.data.inviteSent) toast.success(`Listo. Le mandamos la invitación a ${email.trim()}.`);
      else toast.warning('La agregamos, pero no se pudo mandar el correo. Usa "Reenviar invitación".');
      router.push(`/panel/usuarios/${r.data.id}`); // pending sigue en true: no se puede mandar dos veces
    } catch {
      setPending(false);
      setErrors({ form: NETWORK_ERROR });
    }
  }

  const pill =
    'group/pill flex min-h-12 cursor-pointer items-center rounded-full border border-border bg-card px-5 text-base has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50';

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-8" noValidate>
      <div className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-col gap-2">
          <Label htmlFor="name">Nombre</Label>
          <Input
            id="name"
            ref={nameRef}
            value={name}
            maxLength={60}
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
            onBlur={validateName}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? 'name-error' : undefined}
          />
          {errors.name && <p id="name-error" className="text-destructive">{errors.name}</p>}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Correo</Label>
          <Input
            id="email"
            ref={emailRef}
            type="email"
            value={email}
            autoComplete="off"
            onChange={(e) => setEmail(e.target.value)}
            onBlur={validateEmail}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? 'email-error' : undefined}
          />
          {errors.email && <p id="email-error" className="text-destructive">{errors.email}</p>}
        </div>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-heading text-2xl">Rol</legend>
        <p className="text-muted-foreground">El rol marca las casillas de abajo. Después puedes cambiarlas una por una.</p>
        <div className="flex flex-wrap gap-3">
          {ROLE_KEYS.map((r) => (
            <label key={r} className={pill}>
              <input type="radio" name="role" value={r} checked={role === r} onChange={() => chooseRole(r)} className="sr-only" />
              <Check className="mr-2 hidden size-4 group-has-[:checked]/pill:block" aria-hidden />
              {ROLE_LABELS[r]}
            </label>
          ))}
        </div>
        {perms.has('cuentas.gestionar') && <p className="text-muted-foreground">Tendrá acceso a todo, incluso a manejar las cuentas.</p>}
      </fieldset>

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-2 font-heading text-2xl">Qué puede hacer</legend>
        {catalog.map((p) => (
          <label key={p.key} className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl px-2 py-2 hover:bg-muted">
            <Checkbox checked={perms.has(p.key)} onCheckedChange={(checked) => togglePerm(p.key, checked)} className="mt-0.5" />
            <span>
              <span className="block font-medium">{p.label}</span>
              <span className="block text-sm text-muted-foreground">{p.description}</span>
            </span>
          </label>
        ))}
        {perms.size === 0 && <p className="mt-2 text-muted-foreground">Sin ninguna casilla, podrá entrar pero no verá nada.</p>}
      </fieldset>

      <FormError id="form-error" message={errors.form ?? null} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? 'Agregando…' : 'Agregar y mandar invitación'}
      </Button>
    </form>
  );
}
