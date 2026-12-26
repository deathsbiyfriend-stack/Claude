"use client";
import { useState, useTransition } from "react";
import { signInAction } from "@/app/actions";
import { Field, FormError } from "@/components/field";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, useRequest } from "@/lib/client";

export function RegisterForm({ next, confirms }: { next: string; confirms: boolean }) {
  const { run, pending, error, fields, setError } = useRequest();
  const [signingIn, startSignIn] = useTransition();
  const [form, setForm] = useState({ email: "", username: "", password: "" });
  const bind = (name: keyof typeof form) => ({
    id: name,
    name,
    value: form[name],
    required: true,
    "aria-invalid": Boolean(fields[name]),
    "aria-describedby": `${name}-note`,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [name]: e.target.value }),
  });

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        const made = await run(() => api<{ confirm: boolean }>("/api/auth/register", { json: form }));
        if (!made) return;
        // The new account signs straight in through the same action the login page uses.
        const data = new FormData();
        data.set("email", form.email);
        data.set("password", form.password);
        data.set("next", made.confirm ? "/confirm" : next || "/characters/new");
        startSignIn(async () => {
          const result = await signInAction({ error: null, email: "" }, data);
          if (result?.error) setError(result.error);
        });
      }}
    >
      <Field id="email" label="Email" hint={confirms ? "We send a link here to check it is yours. Only admins can see it." : "Only used to sign in. Only admins can see it."} error={fields.email}>
        <Input {...bind("email")} type="email" autoComplete="email" />
      </Field>
      <Field id="username" label="Username" hint="How other players know you. Your characters get their own names." error={fields.username}>
        <Input {...bind("username")} autoComplete="username" maxLength={24} />
      </Field>
      <Field id="password" label="Password" hint="At least 8 characters." error={fields.password}>
        <Input {...bind("password")} type="password" autoComplete="new-password" />
      </Field>
      {error && Object.keys(fields).length === 0 && <FormError>{error}</FormError>}
      <p>
        <strong>Hypertime is 18+ only.</strong> By creating an account, you confirm that you are 18 or older.
      </p>
      <Button type="submit" variant="gold" size="lg" className="w-full" disabled={pending || signingIn}>
        {pending || signingIn ? "Creating your account" : "Create account"}
      </Button>
      <p className="text-muted-foreground">
        Already have one?{" "}
        <Link className="inline-link" href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}>
          Sign in
        </Link>
      </p>
    </form>
  );
}
