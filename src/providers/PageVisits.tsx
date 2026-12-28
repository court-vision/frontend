"use client";

import { Suspense, useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useReportWebVitals } from "next/web-vitals";
import { COUNTED, countReturns, pageOf, pageOpened, sendSpeedsOnLeave, speedMeasured } from "@/lib/page-visits";

/** Counts each page that is opened, and how fast it was (src/lib/page-visits.ts). Draws nothing. */
export function PageVisits() {
  if (!COUNTED) return null;
  // Its own boundary, so that reading the query leaves the pages around it prerendered.
  return (
    <Suspense fallback={null}>
      <Visits />
    </Suspense>
  );
}

function Visits() {
  const pathname = usePathname();
  const page = pageOf(pathname, useSearchParams());
  useReportWebVitals(speedMeasured);
  useEffect(sendSpeedsOnLeave, []);
  useEffect(countReturns, []);
  // By its path too: one draft room after another is two pages of one name.
  useEffect(() => pageOpened(page), [pathname, page]);
  return null;
}
