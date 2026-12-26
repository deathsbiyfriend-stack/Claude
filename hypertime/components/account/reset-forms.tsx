"use client";
import { useState } from "react";
import Link from "@/components/link";
import { api, useRequest } from "@/lib/client";
import { Field, FormError } from "../field";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

export function ForgotForm() {
  const { run, pending, error, fields } = useRequest();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  if (sent)
    return (
      <div className="space-y-6" role="status">
        <p className="text-lg leading-relaxed">
          If an account uses <strong className="[overflow-wrap:anywhere]">{email}</strong>, a link is on its way. It works for an hour. If nothing comes, look in your spam folder, then ask an admin.
        </p>
        <Button asChild size="lg" variant="outline">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    );
  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await api("/api/account/forgot", { json: { email } });
          setSent(true);
        });
      }}
    >
      <Field id="email" label="Email" hint="The one you signed up with. We send a link to choose a new password." error={fields.email}>
        <Input id="email" name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-describedby="email-note" aria-invalid={Boolean(fields.email)} />
      </Field>
      {!fields.email && <FormError>{error}</FormError>}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Sending" : "Send the link"}
      </Button>
      <p className="text-muted-foreground">
        Remembered it?{" "}
        <Link className="inline-link" href="/login">
          Sign in
        </Link>
      </p>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const { run, pending, error, fields } = useRequest();
  const [password, setPassword] = useState("");
  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await api("/api/account/reset", { json: { token, password } });
          // A full load, so nothing from the old session or the secret address is left behind.
          window.location.replace("/login?changed=1");
        });
      }}
    >
      <Field id="password" label="New password" hint="At least 8 characters. You will be signed out everywhere else." error={fields.password}>
        <Input id="password" name="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby="password-note" aria-invalid={Boolean(fields.password)} />
      </Field>
      {!fields.password && <FormError>{error}</FormError>}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Saving" : "Save new password"}
      </Button>
    </form>
  );
}
