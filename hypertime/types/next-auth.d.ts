import type { Role } from "../generated/prisma/enums";

declare module "next-auth" {
  interface User {
    role: Role;
    version: number;
  }
  interface Session {
    user: { id: string; role: Role; version: number; name?: string | null; email?: string | null };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: Role;
    version?: number;
  }
}
