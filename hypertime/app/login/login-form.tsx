"use client";
import { useActionState } from "react";
import { signInAction } from "@/app/actions";
import { Field, FormError } from "@/components/field";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function LoginForm({ next, changed }: { next: string; changed: boolean }) {
  const [state, action, pending] = useActionState(signInAction, { error: null, email: "" });
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="next" value={next} />
      {changed && !state.error && (
        <p role="status" className="rounded-md bg-card px-4 py-3 font-semibold">
          Your password is changed. Sign in with the new one.
        </p>
      )}
      <Field id="email" label="Email">
        <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={state.email} />
      </Field>
      <Field id="password" label="Password">
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <FormError>{state.error}</FormError>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Signing in" : "Sign in"}
      </Button>
      <p>
        <Link className="inline-link" href="/forgot">
          Forgot your password?
        </Link>
      </p>
      <p className="text-muted-foreground">
        New here?{" "}
        <Link className="inline-link" href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"}>
          Create an account
        </Link>
      </p>
    </form>
  );
}
