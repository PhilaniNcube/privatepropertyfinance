import { cacheLife } from "next/cache";
import config from "@payload-config";
import { getPayload } from "payload";
import {
  ARTICLE_CATEGORY_LABELS,
  type BlogArticleSummary,
} from "@/lib/content/blog";
import {
  CASE_STUDIES,
  getCaseStudy,
  type CaseStudy,
} from "@/lib/content/case-studies";
import type { Article, Media, Project } from "@/payload-types";

export { ARTICLE_CATEGORY_LABELS, type BlogArticleSummary };

export type BlogArticle = BlogArticleSummary & {
  content: Article["content"];
};

async function getPayloadClient() {
  return getPayload({ config });
}

function isMediaDoc(value: unknown): value is Media {
  return (
    typeof value === "object" &&
    value !== null &&
    "url" in value &&
    typeof (value as Media).url === "string"
  );
}

export function mapProjectToCaseStudy(doc: Project): CaseStudy {
  const mediaDoc = isMediaDoc(doc.image?.media) ? doc.image.media : null;
  const src = mediaDoc?.url || doc.image?.fallbackSrc || "";
  const alt = doc.image?.alt || mediaDoc?.alt || doc.headline;

  return {
    slug: doc.slug,
    headline: doc.headline,
    amount: doc.amount,
    location: doc.location,
    loanType: doc.loanType,
    ltv: doc.ltv,
    term: doc.term ?? undefined,
    borrower: doc.borrower,
    challenge: doc.challenge,
    outcome: doc.outcome,
    image: {
      src,
      alt,
      illustrative: Boolean(doc.image?.illustrative),
    },
    serviceSlug: doc.serviceSlug,
    serviceLabel: doc.serviceLabel,
  };
}

function mapArticleToBlogArticle(doc: Article): BlogArticle {
  const mediaDoc = isMediaDoc(doc.featuredImage) ? doc.featuredImage : null;

  return {
    id: doc.id,
    title: doc.title,
    slug: doc.slug,
    excerpt: doc.excerpt,
    category: doc.category,
    categoryLabel: ARTICLE_CATEGORY_LABELS[doc.category] ?? doc.category,
    featuredImage: mediaDoc?.url
      ? {
          src: mediaDoc.url,
          alt: mediaDoc.alt || doc.title,
          width: mediaDoc.width,
          height: mediaDoc.height,
        }
      : null,
    content: doc.content,
    author: doc.author || "Private Property Finance Team",
    publishedAt: doc.publishedAt ?? doc.createdAt ?? null,
    updatedAt: doc.updatedAt ?? null,
    readTimeMinutes: doc.readTimeMinutes ?? null,
    relatedServiceSlug: doc.relatedServiceSlug ?? null,
    seo: {
      metaTitle: doc.seo?.metaTitle ?? null,
      metaDescription: doc.seo?.metaDescription ?? null,
    },
  };
}

export async function getProjects(): Promise<CaseStudy[]> {
  "use cache";
  cacheLife({ revalidate: 60 });

  try {
    const payload = await getPayloadClient();
    const res = await payload.find({
      collection: "projects",
      where: {
        _status: {
          equals: "published",
        },
      },
      sort: "sortOrder",
      limit: 100,
      depth: 1,
    });

    if (res.docs.length > 0) {
      return res.docs.map(mapProjectToCaseStudy);
    }
  } catch (error) {
    console.warn("Falling back to static case studies:", error);
  }

  return CASE_STUDIES;
}

export async function getHomeProjects(): Promise<{
  featured: CaseStudy | undefined;
  secondary: CaseStudy[];
}> {
  "use cache";
  cacheLife({ revalidate: 60 });

  try {
    const payload = await getPayloadClient();
    const res = await payload.find({
      collection: "projects",
      where: {
        _status: {
          equals: "published",
        },
      },
      sort: "sortOrder",
      limit: 100,
      depth: 1,
    });

    if (res.docs.length > 0) {
      const featuredDoc =
        res.docs.find((doc) => doc.featured) ??
        res.docs.find((doc) => doc.slug === "buy-to-let-hong-kong-2-1m") ??
        res.docs[0];
      const featured = featuredDoc
        ? mapProjectToCaseStudy(featuredDoc)
        : undefined;
      const secondary = res.docs
        .filter((doc) => doc.slug !== featured?.slug)
        .slice(0, 3)
        .map(mapProjectToCaseStudy);

      return { featured, secondary };
    }
  } catch (error) {
    console.warn("Falling back to static home case studies:", error);
  }

  const featured =
    getCaseStudy("buy-to-let-hong-kong-2-1m") ?? CASE_STUDIES[0];
  const secondary = CASE_STUDIES.filter(
    (study) => study.slug !== featured?.slug,
  ).slice(0, 3);
  return { featured, secondary };
}

export async function getProjectBySlug(
  slug: string,
): Promise<CaseStudy | undefined> {
  "use cache";
  cacheLife({ revalidate: 60 });

  try {
    const payload = await getPayloadClient();
    const res = await payload.find({
      collection: "projects",
      where: {
        and: [
          {
            slug: {
              equals: slug,
            },
          },
          {
            _status: {
              equals: "published",
            },
          },
        ],
      },
      limit: 1,
      depth: 1,
    });

    if (res.docs[0]) {
      return mapProjectToCaseStudy(res.docs[0]);
    }
  } catch (error) {
    console.warn(`Falling back to static case study "${slug}":`, error);
  }

  return getCaseStudy(slug);
}

export async function getArticles(): Promise<BlogArticle[]> {
  "use cache";
  cacheLife({ revalidate: 60 });

  try {
    const payload = await getPayloadClient();
    const res = await payload.find({
      collection: "articles",
      where: {
        _status: {
          equals: "published",
        },
      },
      sort: "-publishedAt",
      limit: 100,
      depth: 1,
    });

    return res.docs.map(mapArticleToBlogArticle);
  } catch (error) {
    console.warn("Unable to load blog articles from Payload:", error);
    return [];
  }
}

export async function getArticleBySlug(
  slug: string,
): Promise<BlogArticle | null> {
  "use cache";
  cacheLife({ revalidate: 60 });

  try {
    const payload = await getPayloadClient();
    const res = await payload.find({
      collection: "articles",
      where: {
        and: [
          {
            slug: {
              equals: slug,
            },
          },
          {
            _status: {
              equals: "published",
            },
          },
        ],
      },
      limit: 1,
      depth: 1,
    });

    return res.docs[0] ? mapArticleToBlogArticle(res.docs[0]) : null;
  } catch (error) {
    console.warn(`Unable to load blog article "${slug}" from Payload:`, error);
    return null;
  }
}

export async function getRelatedArticles(
  currentSlug: string,
  category: Article["category"],
  limit = 3,
): Promise<BlogArticleSummary[]> {
  "use cache";
  cacheLife({ revalidate: 60 });

  const articles = await getArticles();
  const others = articles.filter((article) => article.slug !== currentSlug);

  const sameCategory = others.filter(
    (article) => article.category === category,
  );
  const otherCategories = others.filter(
    (article) => article.category !== category,
  );

  return [...sameCategory, ...otherCategories]
    .slice(0, limit)
    .map(({ content: _content, ...summary }) => summary);
}
