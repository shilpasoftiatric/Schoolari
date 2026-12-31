import { getUserPlan, canAccessFeature } from "@/lib/subscription-server";
import { LockedFeaturePage } from "@/components/ui/LockedFeaturePage";
import AIChatClient from "./AIChatClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Ask Schoolari AI",
};

export default async function AIPage() {
  const plan = await getUserPlan();

  if (!canAccessFeature(plan, "ai")) {
    return (
      <LockedFeaturePage
        featureName="Ask Schoolari AI"
        requiredPlan="starter"
        currentPlan={plan}
        description="Get personalized AI guidance on scholarships, colleges, essays, and next steps — available on Starter and higher plans."
      />
    );
  }

  return <AIChatClient />;
}
