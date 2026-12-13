import Image from "next/image";
import type { ReactNode } from "react";
import { Breadcrumbs, type Crumb } from "./breadcrumbs";
import { Container } from "./section";

type PageHeroProps = {
  title: string;
  intro: string;
  crumbs: Crumb[];
  image?: { src: string; alt: string };
  actions?: ReactNode;
  children?: ReactNode;
};

export function PageHero({
  title,
  intro,
  crumbs,
  image,
  actions,
  children,
}: PageHeroProps) {
  return (
    <section className="border-b border-line bg-cream pb-12 pt-28 sm:pb-16 sm:pt-32 lg:pb-20 lg:pt-36">
      <Container>
        <Breadcrumbs items={crumbs} />
        <div className="mt-6 max-w-4xl">
          <h1 className="font-serif text-[clamp(2.35rem,4.8vw,4.15rem)] leading-[1.03] tracking-[-0.03em] text-ppf-green">
            {title}
          </h1>
          <p className="mt-5 body-copy">
            {intro}
          </p>
          {actions ? (
            <div className="mt-7 flex flex-wrap items-center gap-4">{actions}</div>
          ) : null}
          {children}
        </div>

        {image ? (
          <div className="mt-10 aspect-[16/9] w-full overflow-clip bg-cream-dark sm:aspect-[21/9]">
            <Image
              src={image.src}
              alt={image.alt}
              width={1600}
              height={760}
              priority
              sizes="(max-width: 1380px) 100vw, 1380px"
              className="h-full w-full object-cover"
            />
          </div>
        ) : null}
      </Container>
    </section>
  );
}
