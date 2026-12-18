import type { Metadata } from "next";
import { ServicePage } from "@/components/site/service-page";
import { getService } from "@/lib/content/services";
import { pageMetadata } from "@/lib/seo";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

const service = getService("foreign-national-buy-to-let-mortgages")!;

export const metadata: Metadata = pageMetadata({
  title: service.metaTitle,
  description: service.metaDescription,
  path: `/${service.slug}`,
});

export default function ForeignNationalBuyToLetPage() {
  return <ServicePage service={service} />;
}
