import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { EssayInterviewWizard } from "./EssayInterviewWizard";
import { getAiDisclaimerStatus } from "@/app/actions/ai-disclaimer";
import { AIDisclaimerModal } from "@/components/ui/AIDisclaimerModal";
import { getUserPlan, canAccessFeature } from "@/lib/subscription-server";
import { LockedFeaturePage } from "@/components/ui/LockedFeaturePage";

export const metadata = {
  title: "New Essay | Schoolari",
};

export const dynamic = "force-dynamic";

export default async function NewEssayPage() {
  const plan = await getUserPlan();
  if (!canAccessFeature(plan, "essays")) {
    return (
      <LockedFeaturePage
        featureName="AI Essay Workspace"
        requiredPlan="starter"
        currentPlan={plan}
        description="Brainstorm, draft, and review essays with AI guidance — available on Starter and higher plans."
      />
    );
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { essayDisclaimerAccepted } = await getAiDisclaimerStatus();

  return (
    <>
      {!essayDisclaimerAccepted && (
        <AIDisclaimerModal isOpen={true} feature="essay" />
      )}
      <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 h-full">
        <EssayInterviewWizard />
      </div>
    </>
  );
}
