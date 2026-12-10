import { notFound, redirect } from "next/navigation";
import { requireUserPage } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { createProfileService } from "@/lib/services/profileService";
import { isFreestyleMode, isModeEnabled } from "@/lib/freestyle/modes";
import { parseInitialTopic } from "@/lib/freestyle/initialTopic";
import { FreestyleSession } from "@/components/freestyle/FreestyleSession";
import { ExamPractice } from "@/components/freestyle/ExamPractice";

export const dynamic = "force-dynamic";

// S14: the mode screen. Unknown or hidden modes are a 404.
export default async function FreestyleModePage(props: {
  params: Promise<{ mode: string }>;
  searchParams: Promise<{ topic?: string | string[] }>;
}) {
  const { mode } = await props.params;
  const user = await requireUserPage(`/freestyle/${encodeURIComponent(mode)}`);
  const { topic } = await props.searchParams;
  if (!isFreestyleMode(mode) || !isModeEnabled(mode)) notFound();
  if (!createProfileService(getDb(), { userId: user.id }).getProfile().onboardingComplete) {
    redirect("/onboarding");
  }
  // S12: exam practice has its own screen and no session (FreestyleSession fetches one on mount).
  if (mode === "exam_practice") return <ExamPractice />;
  // S21: the Dashboard's "Practise in Freestyle" link pre-fills the grammar drill topic.
  return <FreestyleSession mode={mode} initialTopic={parseInitialTopic(topic)} />;
}
