import { createClient, createAdminClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { EssayWorkspace } from "./EssayWorkspace";
import { getAiDisclaimerStatus } from "@/app/actions/ai-disclaimer";
import { AIDisclaimerModal } from "@/components/ui/AIDisclaimerModal";
import { getUserPlan, canAccessFeature } from "@/lib/subscription-server";
import { LockedFeaturePage } from "@/components/ui/LockedFeaturePage";

export const metadata = {
  title: "Essay Editor",
};

export const dynamic = "force-dynamic";

export default async function EssayEditorPage({ params }: { params: Promise<{ id: string }> }) {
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

  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { getStudentDashboardData } = await import("@/services/data-fetcher");
  const { masterId } = await getStudentDashboardData(user.id);
  const adminClient = await createAdminClient();

  const [{ essayDisclaimerAccepted }, { data: essay, error }] = await Promise.all([
    getAiDisclaimerStatus(),
    adminClient
      .from("essays")
      .select("*")
      .eq("id", id)
      .eq("user_id", masterId)
      .maybeSingle(),
  ]);

  if (error || !essay) {
    redirect("/essays");
  }

  const { getUserAiUsage } = await import("@/lib/ai-limits");
  const aiUsage = await getUserAiUsage(masterId);

  return (
    <>
      {!essayDisclaimerAccepted && (
        <AIDisclaimerModal isOpen={true} feature="essay" />
      )}
      <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 h-full">
        <EssayWorkspace initialEssay={essay} aiUsage={aiUsage} />
      </div>
    </>
  );
}
