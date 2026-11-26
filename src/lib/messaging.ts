import { prisma } from "@/lib/prisma";

// Kept out of the "use server" actions file on purpose: every export there
// becomes an endpoint the browser can call, and this one would let anyone
// look up another user's subscription status by id.

// Why an exporter can't post in a thread right now, or null if they can.
// Shared with the thread page so the reply box and the server enforce the
// same two rules: a declined request is closed for good, and messaging is
// a subscriber feature for every message, not just the first one.
export async function exporterReplyBlock(
  exporterId: string,
  connectionStatus: "PENDING" | "ACCEPTED" | "DECLINED",
): Promise<string | null> {
  if (connectionStatus === "DECLINED") {
    return "This company declined your request, so the conversation is closed.";
  }
  const subscription = await prisma.subscription.findUnique({ where: { userId: exporterId }, select: { status: true } });
  if (subscription?.status !== "ACTIVE") {
    return "Your subscription isn't active. Renew it from Billing to keep messaging.";
  }
  return null;
}

