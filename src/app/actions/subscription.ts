"use server";

import Stripe from "stripe";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getPlanFromPriceId, PLAN_INFO, getUserPlan } from "@/lib/subscription-server";
import type { SubscriptionPlan } from "@/lib/subscription-server";
import { sendTrialCancelledEmail } from "@/lib/email";
import { mirrorStripeSubscription } from "@/lib/stripe-mirror";

const PLAN_RANK: Record<NonNullable<SubscriptionPlan>, number> = {
  sidekick: 1,
  starter: 2,
  scholar: 3,
  elite: 4,
};

function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error("Missing STRIPE_SECRET_KEY");
  return new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: "2025-02-24.acacia" as any,
  });
}

/**
 * Self-service plan upgrade via Stripe subscription update.
 * Users can upgrade from their current plan to a higher one.
 */
export async function upgradeSubscriptionPlan(newPriceId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const { getStudentDashboardData } = await import("@/services/data-fetcher");
  const dbData = await getStudentDashboardData(user.id);
  const profile = dbData.userProfile;
  const ownerId = dbData.subscriptionOwnerId || user.id;

  if (!profile) throw new Error("Profile not found");

  const currentPlan = getPlanFromPriceId(profile.stripe_price_id);
  const newPlan = getPlanFromPriceId(newPriceId);

  if (!newPlan) throw new Error("Invalid plan selected.");
  if (currentPlan === newPlan) throw new Error("You are already on this plan.");
  if (currentPlan && PLAN_RANK[newPlan] < PLAN_RANK[currentPlan]) {
    throw new Error("Please contact support to downgrade your plan.");
  }

  // If user does not have an active Stripe subscription (e.g. discount code user upgrading to a paid plan)
  if (!profile.stripe_subscription_id) {
    const stripe = getStripe();
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://members.schoolari.com";
    const customerEmail = user.email || profile.student_email || profile.parent_email || undefined;

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      payment_method_types: ["card"],
      line_items: [{ price: newPriceId, quantity: 1 }],
      client_reference_id: user.id,
      customer: profile.stripe_customer_id || undefined,
      customer_email: profile.stripe_customer_id ? undefined : customerEmail,
      success_url: `${appUrl}/api/stripe/verify?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/profile?canceled=true`,
    });

    return {
      success: true,
      requiresPayment: true,
      paymentUrl: session.url,
      newPlan: PLAN_INFO[newPlan].label,
      status: "pending_checkout",
      amountPaid: 0,
    };
  }

  const stripe = getStripe();
  const subscription = await stripe.subscriptions.retrieve(profile.stripe_subscription_id);
  const subscriptionItemId = subscription.items.data[0].id;
  const oldInvoiceId = typeof subscription.latest_invoice === 'string' 
    ? subscription.latest_invoice 
    : subscription.latest_invoice?.id;

  try {
    const isTrialing = subscription.status === "trialing";
    
    const updateParams: Stripe.SubscriptionUpdateParams = {
      items: [{ id: subscriptionItemId, price: newPriceId }],
      expand: ["latest_invoice"],
    };

    if (isTrialing) {
      updateParams.proration_behavior = "none"; // No immediate charge, keep trial going
    } else {
      updateParams.proration_behavior = "always_invoice";
      updateParams.payment_behavior = "pending_if_incomplete";
    }

    const updated = await stripe.subscriptions.update(profile.stripe_subscription_id, updateParams);

    const latestInvoice = updated.latest_invoice as Stripe.Invoice;

    // If the invoice requires payment (open status)
    if (latestInvoice && latestInvoice.status === "open" && !isTrialing) {
      if (latestInvoice.hosted_invoice_url) {
        return {
          success: true,
          requiresPayment: true,
          paymentUrl: latestInvoice.hosted_invoice_url,
        };
      } else {
        // Edge case: invoice is open but no URL is available
        throw new Error("Payment is required but the invoice URL could not be generated.");
      }
    }

    // Otherwise, the upgrade was fully covered (e.g. $0) or auto-charged successfully.
    // If the invoice ID hasn't changed, Stripe didn't generate a new invoice (proration was $0).
    const isNewInvoice = latestInvoice && latestInvoice.id !== oldInvoiceId;
    const amountPaid = isNewInvoice ? latestInvoice.amount_paid : 0;

    const adminClient = await createAdminClient();
    
    // Sync new plan across entire family (both parent and student profiles)
    if (profile.stripe_subscription_id) {
      await adminClient
        .from("profiles")
        .update({
          stripe_price_id: newPriceId,
          subscription_status: updated.status,
        })
        .eq("stripe_subscription_id", profile.stripe_subscription_id);
    } else {
      await adminClient
        .from("profiles")
        .update({
          stripe_price_id: newPriceId,
          subscription_status: updated.status,
        })
        .eq("id", ownerId);
    }

    if (profile.linked_student_id) {
      await adminClient
        .from("profiles")
        .update({
          stripe_price_id: newPriceId,
          subscription_status: updated.status,
        })
        .eq("id", profile.linked_student_id);
    }

    revalidatePath("/profile");
    revalidatePath("/dashboard");
    revalidatePath("/admin/ai-limits");
    revalidatePath("/admin/users");

    return {
      success: true,
      requiresPayment: false,
      newPlan: PLAN_INFO[newPlan].label,
      status: updated.status,
      amountPaid: isTrialing ? 0 : amountPaid,
    };
  } catch (error: any) {
    throw new Error(error.message || "Failed to upgrade subscription. Please check your payment method.");
  }
}

/**
 * Preview the exact prorated amount for upgrading to a new plan.
 */
export async function getUpgradePreview(targetPriceId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { getStudentDashboardData } = await import("@/services/data-fetcher");
  const dbData = await getStudentDashboardData(user.id);
  const profile = dbData.userProfile;

  if (!profile?.stripe_subscription_id || !profile?.stripe_customer_id) {
    // Discount users or users without an active Stripe subscription are purchasing a new paid plan
    const targetPlan = getPlanFromPriceId(targetPriceId);
    const amountInCents =
      targetPlan === "elite" ? 9900 :
      targetPlan === "scholar" ? 4900 :
      targetPlan === "sidekick" ? 1000 :
      2900;
    const nextMonth = new Date();
    nextMonth.setMonth(nextMonth.getMonth() + 1);

    return {
      amountDue: amountInCents,
      subtotal: amountInCents,
      nextBillingDate: nextMonth.toISOString(),
      isTrialing: false,
      requiresCheckout: true,
    };
  }

  const stripe = getStripe();
  const subscription = await stripe.subscriptions.retrieve(profile.stripe_subscription_id);
  const subscriptionItemId = subscription.items.data[0].id;

  const isTrialing = subscription.status === "trialing";
  
  if (isTrialing) {
    return {
      amountDue: 0,
      subtotal: 0,
      nextBillingDate: new Date((subscription as any).current_period_end * 1000).toISOString(),
      isTrialing: true,
    };
  }

  try {
    const invoice = await stripe.invoices.createPreview({
      customer: profile.stripe_customer_id,
      subscription: profile.stripe_subscription_id,
      subscription_details: {
        proration_behavior: "always_invoice",
        items: [{
          id: subscriptionItemId,
          price: targetPriceId,
        }],
      }
    });

    return {
      amountDue: invoice.amount_due,
      subtotal: invoice.subtotal,
      nextBillingDate: new Date((subscription as any).current_period_end * 1000).toISOString(),
      isTrialing: false,
    };
  } catch (err: any) {
    console.error("Preview error:", err);
    throw new Error("Could not fetch pricing preview. " + err.message);
  }
}

/**
 * Schedule an upgrade for the next billing cycle using Stripe Subscription Schedules.
 */
export async function scheduleSubscriptionUpgrade(targetPriceId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { getStudentDashboardData } = await import("@/services/data-fetcher");
  const dbData = await getStudentDashboardData(user.id);
  const profile = dbData.userProfile;

  if (!profile?.stripe_subscription_id) {
    return { error: "No active subscription" };
  }

  const newPlan = getPlanFromPriceId(targetPriceId);
  if (!targetPriceId || !newPlan) {
    return { error: "Invalid plan selected." };
  }

  const dbCurrentPlan = getPlanFromPriceId(profile.stripe_price_id);
  if (dbCurrentPlan === newPlan) {
    return { error: "You are already on this plan." };
  }
  if (dbCurrentPlan && PLAN_RANK[newPlan] < PLAN_RANK[dbCurrentPlan]) {
    return { error: "Please contact support to downgrade your plan." };
  }

  const stripe = getStripe();
  const subscription = await stripe.subscriptions.retrieve(profile.stripe_subscription_id);

  // Re-validate against live Stripe subscription price to prevent stale-DB downgrades
  const liveCurrentPlan = getPlanFromPriceId(subscription.items.data[0]?.price?.id ?? null);
  if (liveCurrentPlan === newPlan) {
    return { error: "You are already on this plan." };
  }
  if (liveCurrentPlan && PLAN_RANK[newPlan] < PLAN_RANK[liveCurrentPlan]) {
    return { error: "Please contact support to downgrade your plan." };
  }

  // If a schedule already exists, we use it, otherwise create a new one from the subscription
  let scheduleId = subscription.schedule as string;
  let schedule;

  if (!scheduleId) {
    schedule = await stripe.subscriptionSchedules.create({
      from_subscription: subscription.id,
    });
  } else {
    schedule = await stripe.subscriptionSchedules.retrieve(scheduleId);
  }

  const currentPhase = schedule.phases[0]; // The active phase

  // If there's already a future phase, check if it's the exact same plan
  if (schedule.phases.length > 1) {
    const futurePhase = schedule.phases[1];
    const futurePriceId = typeof futurePhase.items[0].price === 'string' 
      ? futurePhase.items[0].price 
      : futurePhase.items[0].price.id;
    
    if (futurePriceId === targetPriceId) {
      return { error: "You already have an upgrade to this plan scheduled for your next billing cycle." };
    }
  }

  // Update schedule to transition to the new plan at the end of the active phase
  try {
    await stripe.subscriptionSchedules.update(schedule.id, {
      phases: [
        {
          start_date: currentPhase.start_date,
          end_date: currentPhase.end_date,
          items: currentPhase.items.map(item => ({ 
            price: typeof item.price === 'string' ? item.price : item.price.id, 
            quantity: item.quantity || 1 
          })),
        },
        {
          items: [{ price: targetPriceId, quantity: 1 }],
        }
      ]
    });
  } catch (err: any) {
    console.error("Schedule update error:", err);
    if (err.message && err.message.includes("missing at least one phase with a `start_date`")) {
      return { error: "You already have a pending plan change scheduled. Please wait for your next billing cycle." };
    }
    return { error: "We couldn't schedule your upgrade. " + (err.message || "Please contact support.") };
  }

  return { success: true };
}

/**
 * Get current subscription info for the profile page.
 * Returns plan label, renewal date, and status.
 */
export async function getSubscriptionInfo(targetUserId?: string) {
  let userId = targetUserId;
  if (!userId) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");
    userId = user.id;
  }

  // Use the data fetcher so that we correctly inherit the "family" subscription state 
  // (e.g. if the student paid but the parent is looking at the profile)
  const { getStudentDashboardData } = await import("@/services/data-fetcher");
  const dbData = await getStudentDashboardData(userId);
  const profile = dbData.userProfile;

  if (!profile) return null;

  let plan = getPlanFromPriceId(profile.stripe_price_id ?? null);
  if (!plan && profile.is_discount_user && (profile.subscription_status === "active" || profile.subscription_status === "trialing")) {
    plan = "starter";
  }
  let renewalDate: string | null = null;

  let stripeStatus = profile.subscription_status;

  if (profile.stripe_subscription_id) {
    try {
      const stripe = getStripe();
      const subscription = await stripe.subscriptions.retrieve(profile.stripe_subscription_id);
      stripeStatus = subscription.status; // Use real Stripe status!
      renewalDate = new Date((subscription as any).current_period_end * 1000).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      });
    } catch {
      // Non-critical; silently fail
    }
  }

  return {
    plan,
    planInfo: plan ? PLAN_INFO[plan] : null,
    status: stripeStatus,
    renewalDate,
    hasSubscription: !!profile.stripe_subscription_id,
  };
}

export async function getUserPlanAction(): Promise<SubscriptionPlan> {
  return await getUserPlan();
}

/**
 * Allows a user to cancel their own subscription (e.g. during trial)
 */
export async function cancelOwnSubscription() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const { getStudentDashboardData } = await import("@/services/data-fetcher");
  const dbData = await getStudentDashboardData(user.id);
  const profile = dbData.userProfile;
  const ownerId = dbData.subscriptionOwnerId || user.id;

  if (!profile?.stripe_subscription_id) {
    throw new Error("No active subscription found.");
  }

  const stripe = getStripe();
  try {
    const subscription = await stripe.subscriptions.retrieve(profile.stripe_subscription_id);

    let immediate = false;
    const adminClient = await createAdminClient();

    if (subscription.status === "trialing") {
      // Cancel immediately for trials in Stripe
      await stripe.subscriptions.cancel(profile.stripe_subscription_id);
      immediate = true;
      
      const updateData = { 
        subscription_status: "canceled",
        trial_cancelled_email_sent: true,
      };

      // 1. Update all profiles sharing this subscription ID
      await adminClient
        .from("profiles")
        .update(updateData)
        .eq("stripe_subscription_id", profile.stripe_subscription_id);

      // 2. Ensure current user, owner, and linked student are all marked canceled
      const profileIds = Array.from(new Set([user.id, ownerId, profile.linked_student_id, dbData.userProfile?.id])).filter(Boolean) as string[];
      await adminClient
        .from("profiles")
        .update(updateData)
        .in("id", profileIds);

      // 3. Mirror across parent/student link
      await mirrorStripeSubscription(ownerId, updateData);
      await mirrorStripeSubscription(user.id, updateData);

      // 4. Send cancellation notice email immediately
      const email = profile.student_email || profile.parent_email || user.email;
      const firstName = profile.student_first_name || profile.parent_first_name || "there";
      if (email) {
        await sendTrialCancelledEmail(email, firstName).catch(console.error);
      }
    } else {
      // Cancel at period end so they can finish their billed cycle
      await stripe.subscriptions.update(profile.stripe_subscription_id, {
        cancel_at_period_end: true,
      });
    }

    revalidatePath("/profile");
    revalidatePath("/dashboard");
    revalidatePath("/pricing");
    revalidatePath("/onboarding");

    return { success: true, immediate };
  } catch (error: any) {
    throw new Error(error.message || "Failed to cancel subscription. Please contact support.");
  }
}

