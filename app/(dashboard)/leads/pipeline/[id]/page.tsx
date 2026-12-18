import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import {
  LeadDetailSection,
  LeadDetailSkeleton,
} from "@/components/leads/sections/lead-detail-section";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

type Params = Promise<{ id: string }>;

export const metadata: Metadata = {
  title: "Lead details",
};

export default function LeadDetailPage({ params }: { params: Params }) {
  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/leads/pipeline"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ppf-mid hover:text-ppf-green"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to pipeline
        </Link>
      </div>

      <Suspense fallback={<LeadDetailSkeleton />}>
        {params.then(({ id }) => (
          <LeadDetailSection id={id} />
        ))}
      </Suspense>
    </div>
  );
}
