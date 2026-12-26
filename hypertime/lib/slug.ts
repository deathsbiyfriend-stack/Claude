import { ApiError } from "./api";

/** The part of the address that names a board or faction. */
export function slugFrom(name: string): string {
  const slug = name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!slug) throw new ApiError(422, "The name needs at least one letter or number.", { name: "Use at least one letter or number." });
  return slug;
}
