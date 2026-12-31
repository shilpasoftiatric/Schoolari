"use client";

import { useState, useEffect, useRef, useTransition } from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  Search,
  ChevronDown,
  Check,
  Calendar,
  ExternalLink,
  RotateCcw,
  Loader2,
  AlertCircle,
  X,
} from "lucide-react";
import {
  ALL_CATEGORIES,
  US_STATES,
  DEADLINE_OPTIONS,
  AWARD_OPTIONS,
  normalizeExternalUrl,
  formatDeadlineUTC,
  formatAwardDisplay,
  type PublicScholarshipRow,
  type ScholarshipFilters,
} from "@/lib/scholarships-query";

interface PublicScholarshipSearchProps {
  scholarships: PublicScholarshipRow[];
  totalCount: number;
  currentPage: number;
  totalPages: number;
  pageSize: number;
  filters: ScholarshipFilters;
  queryError: string | null;
}

function buildSearchHref(
  pathname: string,
  next: {
    search?: string;
    categories?: string[];
    state?: string;
    deadline?: string;
    award?: string;
    page?: number;
  }
): string {
  const params = new URLSearchParams();
  if (next.search && next.search.trim()) {
    params.set("search", next.search.trim());
  }
  if (next.categories && next.categories.length > 0) {
    next.categories.forEach((cat) => params.append("category", cat));
  }
  if (next.state && next.state !== "All") {
    params.set("state", next.state);
  }
  if (next.deadline && next.deadline !== "all") {
    params.set("deadline", next.deadline);
  }
  if (next.award && next.award !== "all") {
    params.set("award", next.award);
  }
  if (next.page && next.page > 1) {
    params.set("page", String(next.page));
  }
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

function getPaginationNumbers(currentPage: number, totalPages: number): (number | "...")[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: (number | "...")[] = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push("...");
  for (let i = start; i <= end; i++) {
    pages.push(i);
  }
  if (end < totalPages - 1) pages.push("...");
  pages.push(totalPages);
  return pages;
}

type DropdownKey = "category" | "state" | "deadline" | "award";

interface FilterSelectDropdownProps {
  label: string;
  value: string;
  defaultValue: string;
  options: readonly { value: string; label: string }[];
  isOpen: boolean;
  onToggle: () => void;
  onSelect: (value: string) => void;
  searchable?: boolean;
  alignRightMobile?: boolean;
}

function FilterSelectDropdown({
  label,
  value,
  defaultValue,
  options,
  isOpen,
  onToggle,
  onSelect,
  searchable = false,
  alignRightMobile = false,
}: FilterSelectDropdownProps) {
  const [filterText, setFilterText] = useState("");
  const isActive = value !== defaultValue;
  const selectedOption = options.find((opt) => opt.value === value) ?? options[0];

  const visibleOptions =
    searchable && filterText.trim()
      ? options.filter((opt) =>
          opt.label.toLowerCase().includes(filterText.trim().toLowerCase())
        )
      : options;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setFilterText("");
          onToggle();
        }}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-label={`Filter by ${label}`}
        className={`w-full h-[54px] rounded-xl bg-white border shadow-sm px-3.5 text-left flex items-center justify-between transition-colors cursor-pointer ${
          isOpen
            ? "border-[#0B4F9C] ring-2 ring-[#0B4F9C]/15"
            : isActive
            ? "border-[#0B4F9C]/60 bg-blue-50/30 hover:border-[#0B4F9C]"
            : "border-slate-200 hover:border-[#0B4F9C]/50"
        }`}
      >
        <div className="min-w-0 pr-2">
          <span className="block text-[11px] font-bold text-[#0B2545] leading-tight">
            {label}
          </span>
          <span
            className={`block text-xs sm:text-[13px] truncate mt-0.5 ${
              isActive ? "font-semibold text-[#0B4F9C]" : "font-medium text-slate-600"
            }`}
          >
            {selectedOption?.label}
          </span>
        </div>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform ${
            isActive ? "text-[#0B4F9C]" : "text-[#0B2545]"
          } ${isOpen ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={`${label} options`}
          className={`absolute top-full mt-2 w-[230px] max-w-[calc(100vw-2rem)] sm:w-full sm:min-w-[210px] bg-white border border-slate-200 rounded-xl shadow-[0_12px_32px_rgba(11,37,69,0.14)] z-50 overflow-hidden ${
            alignRightMobile ? "right-0 lg:left-0 lg:right-auto" : "left-0"
          }`}
        >
          {searchable && (
            <div className="p-2 border-b border-slate-100 bg-slate-50/70">
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder={`Search ${label.toLowerCase()}...`}
                  aria-label={`Search ${label.toLowerCase()} options`}
                  className="w-full h-9 pl-8 pr-2.5 rounded-lg bg-white border border-slate-200 text-xs sm:text-sm font-medium text-[#0B2545] placeholder:text-slate-400 focus:outline-none focus:border-[#0B4F9C]"
                />
              </div>
            </div>
          )}

          <div className="max-h-64 overflow-y-auto p-1.5">
            {visibleOptions.length === 0 ? (
              <p className="px-3 py-3 text-xs text-slate-400 text-center">
                No matches found
              </p>
            ) : (
              visibleOptions.map((opt) => {
                const selected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      setFilterText("");
                      onSelect(opt.value);
                    }}
                    className={`w-full px-3 py-2 rounded-lg text-left text-xs sm:text-[13px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      selected
                        ? "bg-blue-50 text-[#0B4F9C] font-bold"
                        : "text-slate-700 font-medium hover:bg-slate-50"
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {selected && (
                      <Check
                        className="w-3.5 h-3.5 text-[#0B4F9C] shrink-0"
                        strokeWidth={2.75}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const STATE_OPTIONS = US_STATES.map((st) => ({
  value: st,
  label: st === "All" ? "All States" : st,
}));

export function PublicScholarshipSearch({
  scholarships,
  totalCount,
  currentPage,
  totalPages,
  pageSize,
  filters,
  queryError,
}: PublicScholarshipSearchProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const [searchInput, setSearchInput] = useState(filters.search);
  const [selectedCategories, setSelectedCategories] = useState<string[]>(filters.categories);
  const [selectedState, setSelectedState] = useState(filters.state);
  const [selectedDeadline, setSelectedDeadline] = useState(filters.deadline);
  const [selectedAward, setSelectedAward] = useState(filters.award);
  const [openDropdown, setOpenDropdown] = useState<DropdownKey | null>(null);

  const filtersRowRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Close open filter dropdown on click outside or Escape (and discard unapplied Category draft)
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (filtersRowRef.current && !filtersRowRef.current.contains(e.target as Node)) {
        setSelectedCategories(filters.categories);
        setOpenDropdown(null);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setSelectedCategories(filters.categories);
        setOpenDropdown(null);
      }
    }
    if (openDropdown !== null) {
      document.addEventListener("mousedown", handleOutside);
      document.addEventListener("keydown", handleEsc);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [openDropdown, filters.categories]);

  const navigateWithFilters = (overrides?: Partial<ScholarshipFilters>) => {
    const next = {
      search: overrides?.search ?? searchInput,
      categories: overrides?.categories ?? selectedCategories,
      state: overrides?.state ?? selectedState,
      deadline: overrides?.deadline ?? selectedDeadline,
      award: overrides?.award ?? selectedAward,
      page: overrides?.page ?? 1,
    };
    const href = buildSearchHref(pathname, next);
    startTransition(() => {
      router.push(href, { scroll: false });
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setOpenDropdown(null);
    navigateWithFilters({ search: searchInput, page: 1 });
  };

  const handleClearSearch = () => {
    setSearchInput("");
    searchInputRef.current?.focus();
    if (filters.search) {
      navigateWithFilters({ search: "", page: 1 });
    }
  };

  const handleToggleCategory = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleApplyCategories = () => {
    setOpenDropdown(null);
    navigateWithFilters({ categories: selectedCategories, page: 1 });
  };

  const handleStateChange = (value: string) => {
    setOpenDropdown(null);
    setSelectedState(value);
    setSelectedCategories(filters.categories);
    navigateWithFilters({ categories: filters.categories, state: value, page: 1 });
  };

  const handleDeadlineChange = (value: string) => {
    setOpenDropdown(null);
    setSelectedDeadline(value);
    setSelectedCategories(filters.categories);
    navigateWithFilters({ categories: filters.categories, deadline: value, page: 1 });
  };

  const handleAwardChange = (value: string) => {
    setOpenDropdown(null);
    setSelectedAward(value);
    setSelectedCategories(filters.categories);
    navigateWithFilters({ categories: filters.categories, award: value, page: 1 });
  };

  const handleClearAll = () => {
    setSearchInput("");
    setSelectedCategories([]);
    setSelectedState("All");
    setSelectedDeadline("all");
    setSelectedAward("all");
    setOpenDropdown(null);
    startTransition(() => {
      router.push(pathname, { scroll: false });
    });
  };

  const handlePageChange = (targetPage: number) => {
    if (targetPage < 1 || targetPage > totalPages || targetPage === currentPage) return;
    setOpenDropdown(null);
    navigateWithFilters({
      search: filters.search,
      categories: filters.categories,
      state: filters.state,
      deadline: filters.deadline,
      award: filters.award,
      page: targetPage,
    });
    if (typeof window !== "undefined") {
      const resultsEl = document.getElementById("scholarship-results");
      resultsEl?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const hasActiveFilters =
    Boolean(filters.search) ||
    filters.categories.length > 0 ||
    filters.state !== "All" ||
    filters.deadline !== "all" ||
    filters.award !== "all";

  const startIndex = totalCount === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIndex = Math.min(currentPage * pageSize, totalCount);
  const pageNumbers = getPaginationNumbers(currentPage, totalPages);

  return (
    <>
      {/* ── Search Bar & Filter Pills (Tucked tightly against hero bottom like mockup) ── */}
      <div className="relative z-20 -mt-7 sm:-mt-8 max-w-5xl mx-auto px-4 sm:px-6">
        {/* Search Form */}
        <form
          onSubmit={handleSearchSubmit}
          className="bg-white rounded-full border border-slate-200/90 shadow-[0_10px_30px_rgba(11,37,69,0.10)] p-1.5 sm:p-2 flex items-center gap-2"
          role="search"
          aria-label="Search scholarships"
        >
          <Search className="w-5 h-5 sm:w-6 sm:h-6 text-[#0B4F9C] ml-2.5 sm:ml-4 shrink-0" aria-hidden="true" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search scholarships (e.g., STEM, leadership, athletics)"
            aria-label="Search scholarships by name, major, or keywords"
            className="flex-1 min-w-0 h-11 sm:h-12 bg-transparent text-[#0B2545] placeholder:text-slate-500 text-sm sm:text-base font-medium focus:outline-none pr-1"
          />
          {searchInput.length > 0 && (
            <button
              type="button"
              onClick={handleClearSearch}
              disabled={isPending}
              aria-label="Clear search"
              title="Clear search"
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-[#0B2545] hover:bg-slate-100 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
            </button>
          )}
          <button
            type="submit"
            disabled={isPending}
            className="h-10 sm:h-12 px-4 sm:px-8 rounded-full bg-[#0B8A3E] hover:bg-[#087032] active:bg-[#065d29] text-white font-bold text-sm sm:text-base transition-colors shrink-0 cursor-pointer disabled:opacity-70 inline-flex items-center gap-2"
          >
            {isPending && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>Search</span>
          </button>
        </form>

        {/* Filter Row */}
        <div
          ref={filtersRowRef}
          className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3 max-w-4xl mx-auto"
        >
          {/* Category Multi-Select */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setSelectedCategories(filters.categories);
                setOpenDropdown((prev) => (prev === "category" ? null : "category"));
              }}
              aria-expanded={openDropdown === "category"}
              aria-haspopup="listbox"
              className={`w-full h-[54px] rounded-xl bg-white border shadow-sm px-3.5 text-left flex items-center justify-between transition-colors cursor-pointer ${
                openDropdown === "category"
                  ? "border-[#0B4F9C] ring-2 ring-[#0B4F9C]/15"
                  : selectedCategories.length > 0
                  ? "border-[#0B4F9C]/60 bg-blue-50/30 hover:border-[#0B4F9C]"
                  : "border-slate-200 hover:border-[#0B4F9C]/50"
              }`}
            >
              <div className="min-w-0 pr-2">
                <span className="block text-[11px] font-bold text-[#0B2545] leading-tight">
                  Category
                </span>
                <span
                  className={`block text-xs sm:text-[13px] truncate mt-0.5 ${
                    selectedCategories.length > 0
                      ? "font-semibold text-[#0B4F9C]"
                      : "font-medium text-slate-600"
                  }`}
                >
                  {selectedCategories.length === 0
                    ? "All Categories"
                    : selectedCategories.length === 1
                    ? selectedCategories[0]
                    : `${selectedCategories.length} Categories`}
                </span>
              </div>
              <ChevronDown
                className={`w-4 h-4 shrink-0 transition-transform ${
                  selectedCategories.length > 0 ? "text-[#0B4F9C]" : "text-[#0B2545]"
                } ${openDropdown === "category" ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>

            {openDropdown === "category" && (
              <div
                role="listbox"
                aria-multiselectable="true"
                aria-label="Scholarship categories"
                className="absolute top-full left-0 mt-2 w-[280px] max-w-[calc(100vw-2rem)] sm:w-[300px] bg-white border border-slate-200 rounded-xl shadow-[0_12px_32px_rgba(11,37,69,0.14)] z-50 max-h-72 overflow-y-auto p-2"
              >
                {ALL_CATEGORIES.map((cat) => {
                  const checked = selectedCategories.includes(cat);
                  return (
                    <label
                      key={cat}
                      className={`flex items-start gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer select-none transition-colors ${
                        checked ? "bg-blue-50/70" : "hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleCategory(cat)}
                        className="sr-only"
                      />
                      <span
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? "bg-[#0B4F9C] border-[#0B4F9C] text-white"
                            : "border-slate-300 bg-white"
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" strokeWidth={3} />}
                      </span>
                      <span
                        className={`text-xs sm:text-sm leading-snug ${
                          checked
                            ? "font-semibold text-[#0B4F9C]"
                            : "font-medium text-slate-700"
                        }`}
                      >
                        {cat}
                      </span>
                    </label>
                  );
                })}
                <div className="sticky bottom-0 bg-white border-t border-slate-100 mt-1 pt-2 pb-1 px-1 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategories([]);
                      setOpenDropdown(null);
                      navigateWithFilters({ categories: [], page: 1 });
                    }}
                    disabled={selectedCategories.length === 0 && filters.categories.length === 0}
                    className="flex-1 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyCategories}
                    className="flex-1 py-1.5 text-xs font-bold bg-[#0B4F9C] hover:bg-[#083873] text-white rounded-lg transition-colors cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* State (Custom searchable dropdown) */}
          <FilterSelectDropdown
            label="State"
            value={selectedState}
            defaultValue="All"
            options={STATE_OPTIONS}
            isOpen={openDropdown === "state"}
            onToggle={() => {
              setSelectedCategories(filters.categories);
              setOpenDropdown((prev) => (prev === "state" ? null : "state"));
            }}
            onSelect={handleStateChange}
            searchable
            alignRightMobile
          />

          {/* Deadline (Custom dropdown) */}
          <FilterSelectDropdown
            label="Deadline"
            value={selectedDeadline}
            defaultValue="all"
            options={DEADLINE_OPTIONS}
            isOpen={openDropdown === "deadline"}
            onToggle={() => {
              setSelectedCategories(filters.categories);
              setOpenDropdown((prev) => (prev === "deadline" ? null : "deadline"));
            }}
            onSelect={handleDeadlineChange}
          />

          {/* Award Amount (Custom dropdown) */}
          <FilterSelectDropdown
            label="Award Amount"
            value={selectedAward}
            defaultValue="all"
            options={AWARD_OPTIONS}
            isOpen={openDropdown === "award"}
            onToggle={() => {
              setSelectedCategories(filters.categories);
              setOpenDropdown((prev) => (prev === "award" ? null : "award"));
            }}
            onSelect={handleAwardChange}
            alignRightMobile
          />
        </div>
      </div>

      {/* ── Results Section ── */}
      <section
        id="scholarship-results"
        className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-5 scroll-mt-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-3 mb-3">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0B2545] tracking-tight">
              Scholarship Results
            </h2>
            <p className="text-sm text-slate-600 font-medium">
              {totalCount === 0
                ? "Showing 0 scholarships"
                : `Showing ${startIndex.toLocaleString("en-US")}–${endIndex.toLocaleString("en-US")} of ${totalCount.toLocaleString("en-US")} scholarships`}
            </p>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#0B4F9C] hover:text-[#083873] cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Clear Filters
            </button>
          )}
        </div>

        {/* Error State */}
        {queryError ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-6 py-10 text-center">
            <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-[#0B2545]">
              Unable to load scholarships right now
            </h3>
            <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
              Please try again in a moment or clear your current filters.
            </p>
            <button
              type="button"
              onClick={handleClearAll}
              className="mt-5 px-5 py-2.5 rounded-lg bg-[#0B4F9C] hover:bg-[#083873] text-white text-sm font-bold transition-colors cursor-pointer"
            >
              Try Again
            </button>
          </div>
        ) : scholarships.length === 0 ? (
          /* Empty State */
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm px-6 py-16 text-center">
            <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-4">
              <Search className="w-7 h-7" />
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-[#0B2545]">
              No scholarships found
            </h3>
            <p className="text-sm text-slate-600 mt-1.5 max-w-md mx-auto">
              We couldn&apos;t find any active scholarships matching your search or filters.
              Try broadening your keywords or resetting the filters.
            </p>
            <button
              type="button"
              onClick={handleClearAll}
              className="mt-6 px-6 py-2.5 rounded-lg border-2 border-[#0B4F9C] text-[#0B2545] hover:bg-[#0B4F9C] hover:text-white text-sm font-bold transition-colors cursor-pointer"
            >
              Clear All Filters
            </button>
          </div>
        ) : (
          /* Scholarship Result Rows */
          <div
            className={`space-y-2.5 transition-opacity ${
              isPending ? "opacity-60 pointer-events-none" : "opacity-100"
            }`}
          >
            {scholarships.map((scholarship) => {
              const safeApplyUrl = normalizeExternalUrl(scholarship.link);
              const awardText = formatAwardDisplay(
                scholarship.award_amount,
                scholarship.award_amount_value
              );
              const deadlineText = formatDeadlineUTC(scholarship.deadline);
              const descriptionText = (scholarship.description ?? "").trim();

              return (
                <article
                  key={scholarship.id}
                  className="bg-white rounded-xl border border-slate-200/90 shadow-[0_2px_8px_rgba(11,37,69,0.05)] hover:shadow-[0_6px_18px_rgba(11,37,69,0.09)] hover:border-slate-300 transition-all px-4 sm:px-5 py-3 flex flex-col md:flex-row md:items-center gap-3"
                >
                  {/* Title & Description */}
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base sm:text-[17px] font-bold text-[#0B2545] leading-snug">
                      {scholarship.name}
                    </h3>
                    {descriptionText ? (
                      <p className="text-xs sm:text-sm text-slate-600 mt-1 line-clamp-1 leading-relaxed">
                        {descriptionText}
                      </p>
                    ) : scholarship.category ? (
                      <p className="text-xs sm:text-sm text-slate-500 mt-1">
                        Category: {scholarship.category}
                      </p>
                    ) : null}
                  </div>

                  {/* Metadata + Apply Button */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between md:justify-end gap-4 sm:gap-5 pt-3 md:pt-0 border-t md:border-t-0 border-slate-100 shrink-0">
                    {/* Award Amount */}
                    <div className="md:border-l md:border-slate-200 md:pl-5 min-w-[100px] sm:min-w-[115px] max-w-[170px]">
                      <span className="block text-[11px] font-semibold text-slate-500 leading-tight">
                        Award Amount
                      </span>
                      <span className="block text-base sm:text-lg font-extrabold text-[#0B8A3E] mt-0.5 leading-tight break-words">
                        {awardText}
                      </span>
                    </div>

                    {/* Deadline */}
                    <div className="md:border-l md:border-slate-200 md:pl-5 min-w-[115px] sm:min-w-[125px]">
                      <span className="block text-[11px] font-semibold text-slate-500 leading-tight">
                        Deadline
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0B2545] mt-0.5 whitespace-nowrap">
                        <Calendar className="w-3.5 h-3.5 text-[#0B2545] shrink-0" aria-hidden="true" />
                        {deadlineText}
                      </span>
                    </div>

                    {/* Apply CTA */}
                    {safeApplyUrl ? (
                      <a
                        href={safeApplyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Apply for ${scholarship.name} (opens in a new tab)`}
                        className="w-full sm:w-auto sm:min-w-[128px] h-10 px-6 rounded-lg border-2 border-[#0B4F9C] text-[#0B2545] hover:bg-[#0B4F9C] hover:text-white font-bold text-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <span>Apply</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </a>
                    ) : (
                      <span
                        aria-disabled="true"
                        className="w-full sm:w-auto sm:min-w-[128px] h-10 px-6 rounded-lg border-2 border-slate-200 text-slate-400 font-bold text-sm inline-flex items-center justify-center whitespace-nowrap cursor-not-allowed"
                      >
                        Unavailable
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {!queryError && totalPages > 1 && (
          <nav
            aria-label="Scholarship results pagination"
            className="mt-5 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2"
          >
            <button
              type="button"
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage <= 1 || isPending}
              className="px-3 py-1.5 text-sm font-semibold text-[#0B2545] hover:text-[#0B4F9C] disabled:text-slate-400 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              Previous
            </button>

            <span className="h-5 w-px bg-slate-300 mx-1 hidden sm:inline-block" aria-hidden="true" />

            {pageNumbers.map((item, idx) =>
              item === "..." ? (
                <span
                  key={`ellipsis-${idx}`}
                  className="px-2 py-1 text-sm font-semibold text-slate-400 select-none"
                >
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => handlePageChange(item)}
                  disabled={isPending}
                  aria-current={item === currentPage ? "page" : undefined}
                  className={`min-w-[34px] h-[34px] px-2 rounded-md text-sm font-bold transition-colors cursor-pointer ${
                    item === currentPage
                      ? "bg-[#0B4F9C] text-white shadow-sm"
                      : "text-[#0B2545] hover:bg-slate-200/70"
                  }`}
                >
                  {item}
                </button>
              )
            )}

            <span className="h-5 w-px bg-slate-300 mx-1 hidden sm:inline-block" aria-hidden="true" />

            <button
              type="button"
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={currentPage >= totalPages || isPending}
              className="px-3 py-1.5 text-sm font-bold text-[#0B4F9C] hover:text-[#083873] disabled:text-slate-400 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              Next
            </button>
          </nav>
        )}
      </section>
    </>
  );
}
