import Link from "next/link";
import { ChevronRight } from "lucide-react";

export type Crumb = { name: string; href?: string };

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-2 font-sans text-[length:var(--text-sm)] font-medium text-ink/70">
        <li>
          <Link href="/" className="transition-colors hover:text-ppf-green">
            Home
          </Link>
        </li>
        {items.map((item, index) => (
          <li key={`${item.name}-${index}`} className="flex items-center gap-2">
            <ChevronRight className="h-3.5 w-3.5 text-ink/35" aria-hidden="true" />
            {item.href ? (
              <Link href={item.href} className="transition-colors hover:text-ppf-green">
                {item.name}
              </Link>
            ) : (
              <span aria-current="page" className="text-ppf-green">
                {item.name}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
