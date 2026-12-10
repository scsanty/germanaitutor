import { redirect } from "next/navigation";
import { requireUserPage } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { createProfileService } from "@/lib/services/profileService";
import { DeckPage } from "@/components/deck/DeckPage";

export const dynamic = "force-dynamic";

export default async function Flashcards() {
  const user = await requireUserPage("/flashcards");
  if (!createProfileService(getDb(), { userId: user.id }).getProfile().onboardingComplete) {
    redirect("/onboarding");
  }
  return <DeckPage />;
}
