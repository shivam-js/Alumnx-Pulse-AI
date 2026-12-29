import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { ChatWorkspace } from "@/components/chat/chat-workspace";

export const dynamic = "force-dynamic";

export default async function ChatPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  return (
    <ChatWorkspace
      user={{ userId: session.userId, name: session.name, email: session.email }}
    />
  );
}
