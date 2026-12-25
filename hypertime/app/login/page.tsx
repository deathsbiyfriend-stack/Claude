import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { getViewer } from "@/lib/viewer";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getViewer()) redirect("/");
  const { next, changed } = await searchParams;
  return (
    <AuthFrame title="Welcome back">
      <LoginForm next={typeof next === "string" ? next : ""} changed={changed === "1"} />
    </AuthFrame>
  );
}
