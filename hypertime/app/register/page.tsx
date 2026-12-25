import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { emailEnabled } from "@/lib/email";
import { getViewer } from "@/lib/viewer";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Create an account" };

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  if (await getViewer()) redirect("/");
  const { next } = await searchParams;
  return (
    <AuthFrame title="Join Hypertime">
      <RegisterForm next={typeof next === "string" ? next : ""} confirms={emailEnabled()} />
    </AuthFrame>
  );
}
