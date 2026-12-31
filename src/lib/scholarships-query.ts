import type { SupabaseClient } from "@supabase/supabase-js";

export const PUBLIC_SCHOLARSHIPS_PAGE_SIZE = 6;

export const ALL_CATEGORIES = [
  "Agriculture, Food & Natural Resources",
  "Architecture & Construction",
  "Arts & Design",
  "Business & Entrepreneurship",
  "Communications, Journalism & Media",
  "Computer Science & Information Technology",
  "Education",
  "Engineering",
  "General (Open to All Majors)",
  "Health & Medicine",
  "Hospitality, Tourism & Culinary Arts",
  "Humanities",
  "Law, Criminal Justice & Public Safety",
  "Mathematics",
  "Performing Arts (Music, Dance, Theater)",
  "Science",
  "Social Sciences",
  "STEM (General)",
  "Trade & Technical Careers (Skilled Trades)",
  "Transportation, Aviation & Logistics",
  "Veterinary & Animal Sciences",
  "Other",
] as const;

export const US_STATES = [
  "All",
  "Alabama",
  "Alaska",
  "Arizona",
  "Arkansas",
  "California",
  "Colorado",
  "Connecticut",
  "Delaware",
  "Florida",
  "Georgia",
  "Hawaii",
  "Idaho",
  "Illinois",
  "Indiana",
  "Iowa",
  "Kansas",
  "Kentucky",
  "Louisiana",
  "Maine",
  "Maryland",
  "Massachusetts",
  "Michigan",
  "Minnesota",
  "Mississippi",
  "Missouri",
  "Montana",
  "Nebraska",
  "Nevada",
  "New Hampshire",
  "New Jersey",
  "New Mexico",
  "New York",
  "North Carolina",
  "North Dakota",
  "Ohio",
  "Oklahoma",
  "Oregon",
  "Pennsylvania",
  "Rhode Island",
  "South Carolina",
  "South Dakota",
  "Tennessee",
  "Texas",
  "Utah",
  "Vermont",
  "Virginia",
  "Washington",
  "West Virginia",
  "Wisconsin",
  "Wyoming",
] as const;

export const DEADLINE_OPTIONS = [
  { value: "all", label: "Any Deadline" },
  { value: "30", label: "Next 30 Days" },
  { value: "90", label: "Next 3 Months" },
  { value: "180", label: "Next 6 Months" },
] as const;

export const AWARD_OPTIONS = [
  { value: "all", label: "Any Amount" },
  { value: "under_500", label: "Under $500" },
  { value: "500_1000", label: "$500 – $1,000" },
  { value: "1000_2500", label: "$1,000 – $2,500" },
  { value: "2500_5000", label: "$2,500 – $5,000" },
  { value: "5000_10000", label: "$5,000 – $10,000" },
  { value: "above_10000", label: "Above $10,000" },
] as const;

export interface PublicScholarshipRow {
  id: string;
  name: string;
  description: string | null;
  award_amount: string | null;
  award_amount_value: number | null;
  deadline: string | null;
  link: string | null;
  category: string | null;
  eligible_states: string | null;
  state_eligibility_all: boolean | null;
  eligible_majors: string | null;
  featured: boolean | null;
}

export interface ScholarshipFilters {
  categories: string[];
  state: string;
  deadline: string;
  award: string;
  search: string;
  page: number;
}

const PUBLIC_SCHOLARSHIP_COLUMNS =
  "id, name, description, award_amount, award_amount_value, deadline, link, category, eligible_states, state_eligibility_all, eligible_majors, featured";

const VALID_STATES = new Set<string>(US_STATES);
const VALID_CATEGORIES = new Set<string>(ALL_CATEGORIES);
const VALID_DEADLINES = new Set<string>(DEADLINE_OPTIONS.map((d) => d.value));
const VALID_AWARDS = new Set<string>(AWARD_OPTIONS.map((a) => a.value));

export function parseScholarshipFilters(
  searchParams?: Record<string, string | string[] | undefined>
): ScholarshipFilters {
  const rawCategory = searchParams?.category;
  const rawCategories = Array.isArray(rawCategory)
    ? rawCategory
    : rawCategory
    ? [rawCategory]
    : [];
  const categories = Array.from(
    new Set(rawCategories.filter((c) => VALID_CATEGORIES.has(c)))
  );

  const rawState =
    typeof searchParams?.state === "string" ? searchParams.state : "All";
  const state = VALID_STATES.has(rawState) ? rawState : "All";

  const rawDeadline =
    typeof searchParams?.deadline === "string" ? searchParams.deadline : "all";
  const deadline = VALID_DEADLINES.has(rawDeadline) ? rawDeadline : "all";

  const rawAward =
    typeof searchParams?.award === "string" ? searchParams.award : "all";
  const award = VALID_AWARDS.has(rawAward) ? rawAward : "all";

  const search =
    typeof searchParams?.search === "string"
      ? searchParams.search.trim().slice(0, 120)
      : "";

  const rawPage =
    typeof searchParams?.page === "string"
      ? parseInt(searchParams.page, 10)
      : 1;
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;

  return { categories, state, deadline, award, search, page };
}

export async function queryPublicScholarships(
  supabase: SupabaseClient,
  filters: ScholarshipFilters,
  pageSize: number = PUBLIC_SCHOLARSHIPS_PAGE_SIZE
): Promise<{
  scholarships: PublicScholarshipRow[];
  totalCount: number;
  currentPage: number;
  totalPages: number;
  error: string | null;
}> {
  const todayStr = new Date().toISOString().split("T")[0];

  const buildBaseQuery = () => {
    let query = supabase
      .from("scholarships")
      .select(PUBLIC_SCHOLARSHIP_COLUMNS, { count: "exact" })
      .eq("is_active", true);

    if (filters.categories.length > 0) {
      query = query.in("category", filters.categories);
    }

    if (filters.state && filters.state !== "All" && VALID_STATES.has(filters.state)) {
      query = query.or(
        `eligible_states.ilike.%${filters.state}%,state_eligibility_all.eq.true`
      );
    }

    if (filters.deadline && filters.deadline !== "all") {
      const days = parseInt(filters.deadline, 10);
      if (!Number.isNaN(days)) {
        const futureDate = new Date();
        futureDate.setUTCDate(futureDate.getUTCDate() + days);
        const futureStr = futureDate.toISOString().split("T")[0];
        query = query.gte("deadline", todayStr).lte("deadline", futureStr);
      }
    } else {
      query = query.or(`deadline.is.null,deadline.gte.${todayStr}`);
    }

    if (filters.award && filters.award !== "all") {
      if (filters.award === "under_500") query = query.lt("award_amount_value", 500);
      else if (filters.award === "500_1000")
        query = query.gte("award_amount_value", 500).lte("award_amount_value", 1000);
      else if (filters.award === "1000_2500")
        query = query.gte("award_amount_value", 1000).lte("award_amount_value", 2500);
      else if (filters.award === "2500_5000")
        query = query.gte("award_amount_value", 2500).lte("award_amount_value", 5000);
      else if (filters.award === "5000_10000")
        query = query.gte("award_amount_value", 5000).lte("award_amount_value", 10000);
      else if (filters.award === "above_10000")
        query = query.gte("award_amount_value", 10000);
    }

    if (filters.search) {
      // Escape PostgREST double-quotes & backslashes inside quoted pattern
      const escaped = filters.search.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      const pattern = `"%${escaped}%"`;
      query = query.or(
        `name.ilike.${pattern},description.ilike.${pattern},eligible_majors.ilike.${pattern}`
      );
    }

    return query
      .order("featured", { ascending: false })
      .order("deadline", { ascending: true });
  };

  const from = (filters.page - 1) * pageSize;
  const to = from + pageSize - 1;

  const { data, count, error } = await buildBaseQuery().range(from, to);

  if (error) {
    // Handle out-of-range page error (PostgREST PGRST103) by fetching page 1
    if (error.code === "PGRST103" && filters.page > 1) {
      const retry = await buildBaseQuery().range(0, pageSize - 1);
      if (!retry.error) {
        const retryTotal = retry.count ?? 0;
        const retryTotalPages = Math.max(1, Math.ceil(retryTotal / pageSize));
        return {
          scholarships: (retry.data as PublicScholarshipRow[]) ?? [],
          totalCount: retryTotal,
          currentPage: 1,
          totalPages: retryTotalPages,
          error: null,
        };
      }
    }
    return {
      scholarships: [],
      totalCount: 0,
      currentPage: 1,
      totalPages: 1,
      error: error.message,
    };
  }

  const totalCount = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const clampedPage = Math.min(filters.page, totalPages);

  if (filters.page > totalPages && totalCount > 0) {
    const lastFrom = (clampedPage - 1) * pageSize;
    const lastTo = lastFrom + pageSize - 1;
    const clampedRes = await buildBaseQuery().range(lastFrom, lastTo);
    return {
      scholarships: (clampedRes.data as PublicScholarshipRow[]) ?? [],
      totalCount,
      currentPage: clampedPage,
      totalPages,
      error: clampedRes.error ? clampedRes.error.message : null,
    };
  }

  return {
    scholarships: (data as PublicScholarshipRow[]) ?? [],
    totalCount,
    currentPage: clampedPage,
    totalPages,
    error: null,
  };
}

/**
 * Validates external scholarship application URLs so only http(s) links are rendered.
 * Auto-prefixes https:// for bare domains like "www.example.org/apply".
 */
export function normalizeExternalUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Reject unsafe schemes immediately
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("data:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("file:")
  ) {
    return null;
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (!parsed.hostname || !parsed.hostname.includes(".")) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Formats YYYY-MM-DD scholarship deadline dates in UTC to avoid off-by-one timezone shifts.
 */
export function formatDeadlineUTC(deadline: string | null | undefined): string {
  if (!deadline) return "Rolling";
  const datePart = deadline.split("T")[0];
  const parts = datePart.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return deadline;
  }
  const [year, month, day] = parts;
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(utcDate.getTime())) return deadline;

  return utcDate.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Formats award amounts cleanly in US Dollars.
 */
export function formatAwardDisplay(
  awardAmount: string | null | undefined,
  awardAmountValue: number | null | undefined
): string {
  const trimmed = (awardAmount ?? "").trim();
  if (trimmed && trimmed.toUpperCase() !== "NULL") {
    return trimmed;
  }
  if (typeof awardAmountValue === "number" && Number.isFinite(awardAmountValue)) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: awardAmountValue % 1 === 0 ? 0 : 2,
    }).format(awardAmountValue);
  }
  return "Varies";
}
