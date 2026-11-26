import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { readDocument } from "@/lib/storage";

// The only way to read a verification document. Files sit in private
// storage, so this route is the whole access control: admins only, checked
// on every request, and nothing is cached on the way out.
export async function GET(_request: Request, ctx: RouteContext<"/api/admin/documents/[id]">) {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return new Response("Not found", { status: 404 });
  }

  const { id } = await ctx.params;
  const doc = await prisma.verificationDocument.findUnique({ where: { id } });
  if (!doc) return new Response("Not found", { status: 404 });

  const body = await readDocument(doc.storageKey);
  if (!body) return new Response("This file is no longer in storage.", { status: 410 });

  return new Response(Buffer.isBuffer(body) ? new Uint8Array(body) : (body as ReadableStream<Uint8Array>), {
    headers: {
      "Content-Type": doc.contentType,
      // Shown in the browser tab rather than downloaded, under the name it
      // was uploaded with (sanitised at upload time).
      "Content-Disposition": `inline; filename="${doc.originalName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}
