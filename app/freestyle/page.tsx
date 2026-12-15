import { redirect } from "next/navigation";
import { requireUserPage } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { createProfileService } from "@/lib/services/profileService";
import { FreestyleHub } from "@/components/freestyle/FreestyleHub";

export const dynamic = "force-dynamic";

export default async function Freestyle() {
  const user = await requireUserPage("/freestyle");
  if (!createProfileService(getDb(), { userId: user.id }).getProfile().onboardingComplete) {
    redirect("/onboarding");
  }
  return <FreestyleHub />;
}
