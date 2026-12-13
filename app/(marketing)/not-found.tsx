import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Container } from "@/components/site/section";

export const metadata: Metadata = {
  title: "Page not found | Private Property Finance",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <section className="flex min-h-[75vh] items-center bg-cream pb-20 pt-28">
      <Container>
        <div className="max-w-2xl">
          <h1 className="font-serif text-[clamp(2.5rem,5vw,4rem)] leading-[1.04] tracking-[-0.025em] text-ppf-green">
            This page has moved on
          </h1>
          <p className="mt-5 body-copy">
            The page you were looking for isn&apos;t here. It may have been
            replaced as part of the new site. Try{" "}
            <Link
              href="/services"
              className="font-semibold text-ppf-green underline decoration-ppf-mid/50 underline-offset-4"
            >
              our services
            </Link>{" "}
            or{" "}
            <Link
              href="/contact-us"
              className="font-semibold text-ppf-green underline decoration-ppf-mid/50 underline-offset-4"
            >
              contact us
            </Link>
            , or call us on{" "}
            <a
              href="tel:+441613990207"
              className="font-semibold tabular-nums text-ppf-green underline decoration-ppf-mid/50 underline-offset-4"
            >
              0161 399 0207
            </a>
            .
          </p>
          <div className="mt-8">
            <Link href="/" className="btn-primary">
              Back to the homepage
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </Container>
    </section>
  );
}
