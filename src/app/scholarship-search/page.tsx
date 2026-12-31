import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getMemberUrl, getScholarshipsUrl } from "@/lib/config";
import {
  PUBLIC_SCHOLARSHIPS_PAGE_SIZE,
  parseScholarshipFilters,
  queryPublicScholarships,
} from "@/lib/scholarships-query";
import { PublicScholarshipSearch } from "@/components/public/PublicScholarshipSearch";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const canonicalUrl = getScholarshipsUrl();
  return {
    title: "Free Scholarship Search",
    description:
      "Search active US scholarships for free with no account needed. Filter by category, state, deadline, and award amount — then apply directly.",
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: "Search Thousands of Scholarships — Free | Schoolari",
      description:
        "100% free to search. No account needed. Filter by category, state, deadline, and award amount.",
      url: canonicalUrl,
      type: "website",
    },
  };
}

export default async function PublicScholarshipSearchPage(props: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const rawParams = (await props.searchParams) ?? {};
  const filters = parseScholarshipFilters(rawParams);

  const supabase = await createClient();
  const { scholarships, totalCount, currentPage, totalPages, error } =
    await queryPublicScholarships(supabase, filters, PUBLIC_SCHOLARSHIPS_PAGE_SIZE);

  const memberUrl = getMemberUrl();
  const loginUrl = `${memberUrl}/login`;
  const signupUrl = `${memberUrl}/signup`;
  const currentYear = new Date().getFullYear();
  const filtersKey = JSON.stringify({
    s: filters.search,
    c: filters.categories,
    st: filters.state,
    d: filters.deadline,
    a: filters.award,
    p: currentPage,
  });

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F8FC] text-[#0B2545]">
      {/* ── Top Header ── */}
      <header className="bg-white border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-[64px] flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 sm:gap-5 min-w-0">
            <Link href="/" className="shrink-0 flex items-center" aria-label="Schoolari Scholarship Search Home">
              <Image
                src="/images/Schoolari_logo.png"
                alt="Schoolari"
                width={148}
                height={50}
                priority
                className="h-9 sm:h-10 w-auto object-contain"
              />
            </Link>
            <span className="hidden sm:inline-block h-7 w-px bg-slate-300" aria-hidden="true" />
            <span className="hidden sm:inline-block text-sm font-bold text-[#0B4F9C] border-b-2 border-[#0B4F9C] pb-0.5 whitespace-nowrap">
              Scholarship Search
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <a
              href={loginUrl}
              className="h-9 sm:h-10 px-3 sm:px-5 rounded-lg border border-[#0B4F9C] text-[#0B2545] hover:bg-blue-50 font-bold text-xs sm:text-sm inline-flex items-center justify-center transition-colors whitespace-nowrap"
            >
              Log In
            </a>
            <a
              href={signupUrl}
              className="h-9 sm:h-10 px-3.5 sm:px-6 rounded-lg bg-[#0B8A3E] hover:bg-[#087032] text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center transition-colors whitespace-nowrap"
            >
              Upgrade
            </a>
          </div>
        </div>
      </header>

      {/* ── Top Promo Strip ── */}
      <div className="bg-gradient-to-r from-[#08306B] via-[#0B4F9C] to-[#08306B] text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-5 text-center sm:text-left">
          <p className="text-xs sm:text-sm font-medium text-blue-50">
            Upgrade to unlock all Schoolari AI features. Save time, stay organized, and make scholarship season easier for students and parents.
          </p>
          <a
            href={signupUrl}
            className="h-8 px-5 rounded-lg bg-[#0B8A3E] hover:bg-[#087032] border border-white/60 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center transition-colors shrink-0 whitespace-nowrap"
          >
            Upgrade
          </a>
        </div>
      </div>

      {/* ── Main Content ── */}
      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden bg-gradient-to-b from-white via-[#F6FAFE] to-[#E6F1FC] border-b border-slate-200/60">
          {/* Soft wave accents matching mockup */}
          <svg
            viewBox="0 0 1440 280"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-36 sm:h-48 text-[#D8E9FA]/65"
          >
            <path
              d="M0,180 C240,120 420,240 720,165 C1020,90 1200,15 1440,55 L1440,280 L0,280 Z"
              fill="currentColor"
            />
          </svg>
          <svg
            viewBox="0 0 1440 240"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-24 sm:h-32 text-[#CBE2F8]/55"
          >
            <path
              d="M0,95 C300,165 560,40 900,115 C1150,170 1300,110 1440,85 L1440,240 L0,240 Z"
              fill="currentColor"
            />
          </svg>

          <div className="relative max-w-5xl mx-auto px-4 sm:px-6 pt-4 sm:pt-5 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-2 items-end">
            <div className="lg:col-span-7 text-center lg:text-left pb-1 sm:pb-3 lg:pb-10">
              <h1 className="text-3xl sm:text-5xl lg:text-[50px] font-extrabold tracking-tight text-[#0B2545] leading-[1.06]">
                Search thousands of scholarships.{" "}
                <span className="relative inline-block text-[#0B8A3E] italic pr-1">
                  Free.
                  <svg
                    viewBox="0 0 180 18"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                    className="w-full h-3 sm:h-3.5 -mt-1 text-[#0B8A3E]"
                  >
                    <path
                      d="M3 13C45 4 125 2 177 9"
                      stroke="currentColor"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>
              <p className="mt-2.5 sm:mt-3 text-base sm:text-lg font-semibold text-[#0B2545]/90">
                100% free to search. No account needed.
              </p>
            </div>

            <div className="lg:col-span-5 flex justify-center lg:justify-end self-end">
              <div className="relative w-[220px] sm:w-[265px] lg:w-[300px] aspect-[917/815] -mb-2 sm:-mb-4 lg:-mb-7 select-none">
                <Image
                  src="/images/scholarship-search-hero.webp"
                  alt="Smiling students holding notebooks ready to apply for scholarships"
                  fill
                  priority
                  sizes="(max-width: 640px) 220px, (max-width: 1024px) 265px, 300px"
                  className="object-contain object-bottom drop-shadow-[0_10px_24px_rgba(11,37,69,0.08)]"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Search, Filters, Results & Pagination */}
        <PublicScholarshipSearch
          key={filtersKey}
          scholarships={scholarships}
          totalCount={totalCount}
          currentPage={currentPage}
          totalPages={totalPages}
          pageSize={PUBLIC_SCHOLARSHIPS_PAGE_SIZE}
          filters={filters}
          queryError={error}
        />

        {/* Bottom Upgrade CTA Banner */}
        <section className="max-w-5xl mx-auto px-4 sm:px-6 pt-2 pb-8">
          <div className="rounded-2xl bg-gradient-to-r from-[#0A3C86] via-[#0B56A8] to-[#0A3C86] shadow-md px-6 sm:px-8 py-5 flex flex-col md:flex-row items-center justify-between gap-4 text-white">
            <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-6 text-center md:text-left">
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight sm:whitespace-nowrap">
                Get more from Schoolari.
              </h2>
              <span className="hidden md:inline-block h-10 w-px bg-white/30" aria-hidden="true" />
              <p className="text-sm sm:text-[15px] text-blue-50 max-w-md leading-relaxed">
                Upgrade to use all Schoolari AI features: essay help, resume builder, and college matching. Easier for students, helpful for parents.
              </p>
            </div>
            <a
              href={signupUrl}
              className="h-11 px-8 rounded-lg bg-[#0B8A3E] hover:bg-[#087032] border border-white/60 text-white font-bold text-sm sm:text-base inline-flex items-center justify-center transition-colors shrink-0 whitespace-nowrap"
            >
              Upgrade
            </a>
          </div>
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="bg-[#082752] text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="bg-white rounded-md px-2.5 py-1 flex items-center">
              <Image
                src="/images/Schoolari_logo.png"
                alt="Schoolari"
                width={110}
                height={37}
                className="h-6 w-auto object-contain"
              />
            </div>
            <span className="hidden sm:inline-block h-5 w-px bg-white/25" aria-hidden="true" />
            <p className="text-xs sm:text-sm text-blue-100/90">
              &copy; {currentYear} Schoolari. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
