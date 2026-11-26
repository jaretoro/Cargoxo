"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { exporterReplyBlock } from "@/lib/messaging";

// Matches maxLength on both message boxes. Enforced here as well because the
// browser limit is advisory: a hand-made POST could otherwise store a
// message of any size and dump it on the other side of the thread.
const MAX_MESSAGE_LENGTH = 2000;

// Toggles a logistics company in/out of the current exporter's saved list.
// Saving doesn't require a subscription — it's just a bookmark, not a
// contact reveal — so this is only gated on being a logged-in exporter.
// `redirectTo` comes back from a form field so the save button can return
// the exporter to whatever filtered view they were looking at. That means it
// is attacker-controllable, so it's only honoured when it's a path on this
// site — "//evil.com" and "https://evil.com" both fall back to the default
// rather than becoming an open redirect.
function safeRedirectPath(value: FormDataEntryValue | null, fallback: string): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return fallback;
  return value;
}

export async function toggleSaveAction(formData: FormData) {
  const session = await auth();
  if (!session?.user || session.user.role !== "EXPORTER") redirect("/login");

  const logisticsId = formData.get("logisticsId") as string;
  const redirectTo = safeRedirectPath(formData.get("redirectTo"), "/dashboard/exporter");
  if (!logisticsId) redirect(redirectTo);

  const existing = await prisma.savedAgent.findUnique({
    where: { exporterId_logisticsId: { exporterId: session.user.id, logisticsId } },
  });

  if (existing) {
    await prisma.savedAgent.delete({ where: { id: existing.id } });
  } else {
    await prisma.savedAgent.create({ data: { exporterId: session.user.id, logisticsId } });
  }

  revalidatePath("/dashboard/exporter");
  revalidatePath("/dashboard/exporter/saved");
  redirect(redirectTo);
}

// Creates (or resumes) the Connection thread with a logistics company and
// logs the opening message, then drops the exporter straight into the
// thread. This is what the "Message" button on an agent card without an
// existing connection points at.
export async function startConversationAction(formData: FormData) {
  const session = await auth();
  if (!session?.user || session.user.role !== "EXPORTER") redirect("/login");

  const logisticsId = formData.get("logisticsId") as string;
  const body = (formData.get("body") as string)?.trim();

  // Every rejection path comes back to the compose page carrying the typed
  // message. A subscription that lapsed mid-draft used to bounce the
  // exporter to the browse page and lose whatever they'd written.
  const backToCompose = (message: string) => {
    const params = new URLSearchParams({ logistics: logisticsId ?? "", error: message });
    // Capped so an oversized draft can't produce a URL too long to load.
    if (body) params.set("draft", body.slice(0, MAX_MESSAGE_LENGTH));
    redirect(`/dashboard/exporter/messages/new?${params.toString()}`);
  };

  if (!logisticsId) redirect("/dashboard/exporter");

  const subscription = await prisma.subscription.findUnique({ where: { userId: session.user.id } });
  if (subscription?.status !== "ACTIVE") {
    backToCompose("An active subscription is required to message logistics companies.");
  }
  if (!body) backToCompose("A message is required.");
  if (body.length > MAX_MESSAGE_LENGTH) backToCompose(`Messages can be up to ${MAX_MESSAGE_LENGTH} characters.`);

  const logistics = await prisma.logisticsProfile.findUnique({ where: { userId: logisticsId } });
  if (!logistics || logistics.verificationStatus !== "VERIFIED") {
    redirect("/dashboard/exporter?error=That+logistics+company+is+not+available.");
  }

  // One request per exporter–company pair. This used to upsert, which reset
  // a DECLINED request back to PENDING, so a company that said no could be
  // asked again and again. An existing thread is never reopened here; the
  // exporter is sent to it, where the thread's own rules apply.
  const existing = await prisma.connection.findUnique({
    where: { exporterId_logisticsId: { exporterId: session.user.id, logisticsId } },
    select: { id: true },
  });
  if (existing) redirect(`/dashboard/exporter/messages/${existing.id}`);

  const connection = await prisma.$transaction(async (tx) => {
    const created = await tx.connection.create({
      data: { exporterId: session.user.id, logisticsId, message: body, status: "PENDING" },
    });
    await tx.message.create({ data: { connectionId: created.id, senderId: session.user.id, body } });
    return created;
  });

  revalidatePath("/dashboard/exporter/messages");
  revalidatePath("/dashboard/logistics");
  redirect(`/dashboard/exporter/messages/${connection.id}`);
}

// Posts a reply into an existing thread. Works for either side of the
// Connection — checked by membership, not by role — since both the
// exporter and the logistics company can reply once a thread exists.
// Exporters additionally pass exporterReplyBlock; the logistics company
// can always reply in its own threads.
export async function sendMessageAction(formData: FormData) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const connectionId = formData.get("connectionId") as string;
  const body = (formData.get("body") as string)?.trim();
  const base = session.user.role === "EXPORTER" ? "/dashboard/exporter" : "/dashboard/logistics";

  if (!connectionId || !body) {
    redirect(`${base}/messages/${connectionId}?error=A+message+is+required.`);
  }
  if (body.length > MAX_MESSAGE_LENGTH) {
    redirect(`${base}/messages/${connectionId}?error=${encodeURIComponent(`Messages can be up to ${MAX_MESSAGE_LENGTH} characters.`)}`);
  }

  const connection = await prisma.connection.findUnique({ where: { id: connectionId } });
  if (!connection || (connection.exporterId !== session.user.id && connection.logisticsId !== session.user.id)) {
    redirect(base);
  }

  if (connection.exporterId === session.user.id) {
    const blocked = await exporterReplyBlock(session.user.id, connection.status);
    if (blocked) redirect(`${base}/messages/${connectionId}?error=${encodeURIComponent(blocked)}`);
  }

  await prisma.message.create({ data: { connectionId, senderId: session.user.id, body } });

  revalidatePath(`/dashboard/exporter/messages/${connectionId}`);
  revalidatePath(`/dashboard/logistics/messages/${connectionId}`);
  revalidatePath("/dashboard/exporter/messages");
  revalidatePath("/dashboard/logistics/messages");
  redirect(`${base}/messages/${connectionId}`);
}
