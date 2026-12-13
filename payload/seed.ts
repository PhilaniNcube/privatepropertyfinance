import dotenv from "dotenv";
import { getPayload } from "payload";
import { CASE_STUDIES } from "../lib/content/case-studies.ts";
import type { Project } from "../payload-types.ts";

dotenv.config({ path: ".env.local" });
dotenv.config();

async function seed() {
  const { default: config } = await import("../payload.config.ts");
  const payload = await getPayload({ config });

  let created = 0;
  let skipped = 0;

  for (let i = 0; i < CASE_STUDIES.length; i++) {
    const study = CASE_STUDIES[i];
    const existing = await payload.find({
      collection: "projects",
      where: {
        slug: {
          equals: study.slug,
        },
      },
      limit: 1,
    });

    if (existing.docs.length > 0) {
      skipped += 1;
      console.log(`Skipped existing project: ${study.slug}`);
      continue;
    }

    await payload.create({
      collection: "projects",
      data: {
        slug: study.slug,
        headline: study.headline,
        amount: study.amount,
        location: study.location,
        loanType: study.loanType,
        ltv: study.ltv,
        term: study.term,
        borrower: study.borrower,
        challenge: study.challenge,
        outcome: study.outcome,
        featured: study.slug === "buy-to-let-hong-kong-2-1m",
        sortOrder: i,
        image: {
          fallbackSrc: study.image.src,
          alt: study.image.alt,
          illustrative: Boolean(study.image.illustrative),
        },
        serviceSlug: study.serviceSlug as Project["serviceSlug"],
        serviceLabel: study.serviceLabel,
        _status: "published",
      },
    });

    created += 1;
    console.log(`Created project: ${study.slug}`);
  }

  console.log(
    `Seed complete. Created: ${created}, Skipped: ${skipped}, Total: ${CASE_STUDIES.length}`,
  );
  process.exit(0);
}

seed().catch((error) => {
  console.error("Failed to seed Payload projects:", error);
  process.exit(1);
});
