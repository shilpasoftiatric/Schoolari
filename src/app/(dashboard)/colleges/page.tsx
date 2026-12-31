import { getSavedColleges } from "@/app/actions/colleges";
import { CollegeDashboard } from "./CollegeDashboard";
import { getUserPlan, canAccessFeature } from "@/lib/subscription-server";
import { LockedFeaturePage } from "@/components/ui/LockedFeaturePage";

export const metadata = {
  title: "College Planning",
};

export default async function CollegesPage() {
  const plan = await getUserPlan();
  if (!canAccessFeature(plan, "colleges")) {
    return (
      <LockedFeaturePage
        featureName="College Match & Planning"
        requiredPlan="starter"
        currentPlan={plan}
        description="Get personalized college recommendations and manage your college list — available on Starter and higher plans."
      />
    );
  }

  const colleges = await getSavedColleges();

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 max-w-7xl mx-auto h-full flex flex-col">
      <CollegeDashboard initialColleges={colleges} />
    </div>
  );
}
