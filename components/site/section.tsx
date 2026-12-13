import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";

export function Container({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`container-ppf ${className}`}>{children}</div>;
}

export function Section({
  children,
  className = "",
  id,
  tone = "cream",
}: {
  children: ReactNode;
  className?: string;
  id?: string;
  tone?: "cream" | "white" | "navy" | "sand";
}) {
  const tones = {
    cream: "bg-cream text-ink",
    white: "bg-white text-ink",
    sand: "bg-cream-dark text-ink",
    navy: "bg-ppf-green text-cream",
  };
  return (
    <section id={id} className={`${tones[tone]} py-16 sm:py-20 lg:py-24 ${className}`}>
      {children}
    </section>
  );
}

export function SectionHeading({
  title,
  intro,
  align = "left",
  light = false,
  className = "",
}: {
  title: ReactNode;
  intro?: ReactNode;
  align?: "left" | "center";
  light?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`${align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-3xl"} ${className}`}
    >
      <h2
        className={`font-serif text-[length:var(--text-heading)] leading-[1.1] tracking-[-0.02em] ${
          light ? "text-cream" : "text-ppf-green"
        }`}
      >
        {title}
      </h2>
      {intro ? (
        <div className={`mt-5 ${light ? "body-copy-light" : "body-copy"} ${align === "center" ? "mx-auto" : ""}`}>
          {intro}
        </div>
      ) : null}
    </div>
  );
}

export function TextLink({
  href,
  children,
  light = false,
  className = "",
}: {
  href: string;
  children: ReactNode;
  light?: boolean;
  className?: string;
}) {
  return (
    <Link href={href} className={`${light ? "link-arrow-light" : "link-arrow"} ${className}`}>
      {children}
      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

export function Stat({
  value,
  label,
  light = false,
}: {
  value: string;
  label: string;
  light?: boolean;
}) {
  return (
    <div>
      <p className={`font-serif text-[length:var(--text-heading)] leading-none tabular-nums ${light ? "text-cream" : "text-ppf-green"}`}>
        {value}
      </p>
      <p
        className={`mt-2.5 font-sans text-[length:var(--text-sm)] font-medium ${
          light ? "text-cream/75" : "text-ink/75"
        }`}
      >
        {label}
      </p>
    </div>
  );
}
