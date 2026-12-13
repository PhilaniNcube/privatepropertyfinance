import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { Service } from "@/lib/content/services";

export function ServiceCard({ service }: { service: Service }) {
  return (
    <Link
      href={`/${service.slug}`}
      className="group flex h-full flex-col border-t border-ppf-green/25 bg-transparent p-6 transition-colors duration-180 ease-out-expo hover:bg-white sm:p-8"
    >
      <h3 className="font-serif text-[length:var(--text-body)] font-semibold leading-snug text-ppf-green">
        {service.card.title}
      </h3>
      <p className="mt-3 flex-1 text-[length:var(--text-body)] leading-[1.68] text-ink/80">
        {service.card.body}
      </p>
      <span className="mt-6 inline-flex items-center gap-2 font-sans text-[length:var(--text-sm)] font-semibold text-ppf-green">
        Explore {service.navLabel.toLowerCase()}
        <ArrowUpRight
          className="h-4 w-4 text-ppf-ink transition-transform duration-180 ease-out-expo group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </span>
    </Link>
  );
}
