import { redirect } from "next/navigation";
import { auth } from "@/auth";

// Every admin page calls this itself, rather than leaning on the check in
// src/app/admin/layout.tsx. Layouts don't re-render on client-side
// navigation, so on its own a layout check can let a page's data through
// without anyone being re-checked. proxy.ts guards /admin too, but it's an
// optimistic JWT check, never meant to be the only line.
export async function requireAdminPage() {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") redirect("/login");
  return session.user;
}
