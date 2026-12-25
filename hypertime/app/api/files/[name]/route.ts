import { readImage } from "@/lib/uploads";

export async function GET(_req: Request, { params }: RouteContext<"/api/files/[name]">) {
  const image = await readImage((await params).name);
  if (!image) return new Response("Not found", { status: 404 });
  // Names are random and files never change, so they can be cached for good.
  return new Response(new Uint8Array(image), { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" } });
}
