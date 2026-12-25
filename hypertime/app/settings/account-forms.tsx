"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Field, FormError } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, useRequest } from "@/lib/client";

export function EmailForm({ email, confirms }: { email: string; confirms: boolean }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [form, setForm] = useState({ email: "", current: "" });
  const shown = fields.email || fields.current;
  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await api("/api/account/email", { method: "PATCH", json: form });
          toast.success("Email changed", { description: confirms ? "We sent a link to the new address." : undefined });
          setForm({ email: "", current: "" });
          router.refresh();
        });
      }}
    >
      <h3 className="text-xl">Change your email</h3>
      <p className="text-muted-foreground">
        You sign in with <strong className="[overflow-wrap:anywhere] text-foreground">{email}</strong>.
      </p>
      <Field id="new-email" label="New email" hint={confirms ? "You will have to confirm it before you can post again." : undefined} error={fields.email}>
        <Input id="new-email" type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} aria-describedby="new-email-note" aria-invalid={Boolean(fields.email)} />
      </Field>
      <Field id="email-current" label="Current password" error={fields.current}>
        <Input id="email-current" type="password" autoComplete="current-password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} aria-describedby="email-current-note" aria-invalid={Boolean(fields.current)} />
      </Field>
      {!shown && <FormError>{error}</FormError>}
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "Saving" : "Change email"}
      </Button>
    </form>
  );
}

export function PasswordForm({ email }: { email: string }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [form, setForm] = useState({ current: "", password: "" });
  const shown = fields.current || fields.password;
  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await api("/api/account/password", { method: "PATCH", json: form });
          toast.success("Password changed", { description: "Any other device you were signed in on is signed out." });
          setForm({ current: "", password: "" });
          router.refresh();
        });
      }}
    >
      <h3 className="text-xl">Change your password</h3>
      {/* Lets a password manager know which account this is for. */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <Field id="password-current" label="Current password" error={fields.current}>
        <Input id="password-current" type="password" autoComplete="current-password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} aria-describedby="password-current-note" aria-invalid={Boolean(fields.current)} />
      </Field>
      <Field id="new-password" label="New password" hint="At least 8 characters." error={fields.password}>
        <Input id="new-password" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} aria-describedby="new-password-note" aria-invalid={Boolean(fields.password)} />
      </Field>
      {!shown && <FormError>{error}</FormError>}
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "Saving" : "Change password"}
      </Button>
    </form>
  );
}
