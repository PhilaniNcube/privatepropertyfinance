import type { ReactNode } from "react";
import { Flame, Snowflake, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  FINANCE_LINE_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
} from "@/lib/leads/format";
import type {
  FinanceLine,
  LeadPriority,
  LeadSource,
  LeadStatus,
} from "@/lib/leads/types";

const pillTones = {
  positive: "border-[#ABEFC6] bg-[#ECFDF3] text-[#067647]",
  warning: "border-[#FEDF89] bg-[#FFFAEB] text-[#B54708]",
  danger: "border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]",
  info: "border-[#B9E0D9] bg-[#EDF7F5] text-[#005249]",
  neutral: "border-line bg-[#F4F5F2] text-ink/65",
  brand: "border-ppf-green bg-ppf-green text-white",
} as const;

export type PillTone = keyof typeof pillTones;

export function Pill({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: PillTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-tight",
        pillTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function FinanceLineBadge({
  financeLine,
  className,
}: {
  financeLine: FinanceLine;
  className?: string;
}) {
  return (
    <Pill tone="info" className={className}>
      {FINANCE_LINE_LABELS[financeLine]}
    </Pill>
  );
}

export function StatusBadge({ status }: { status: LeadStatus }) {
  const tone: PillTone =
    status === "won" || status === "qualified"
      ? "positive"
      : status === "contacted" || status === "reviewing"
        ? "info"
        : status === "suppressed"
          ? "danger"
          : status === "lost"
            ? "neutral"
            : "warning";
  return <Pill tone={tone}>{STATUS_LABELS[status]}</Pill>;
}

export function PriorityBadge({ priority }: { priority: LeadPriority }) {
  const tone: PillTone =
    priority === "hot" ? "danger" : priority === "warm" ? "warning" : "neutral";
  const Icon =
    priority === "hot" ? Flame : priority === "warm" ? Sun : Snowflake;
  return (
    <Pill tone={tone}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {PRIORITY_LABELS[priority]}
    </Pill>
  );
}

export function SourceBadge({ source }: { source: LeadSource }) {
  return (
    <Pill tone={source === "demo" ? "warning" : "positive"}>
      {source === "demo" ? "Demo sample" : "Companies House"}
    </Pill>
  );
}

export function ScoreRing({
  score,
  priority = priorityForDisplay(score),
  size = "md",
}: {
  score: number;
  priority?: LeadPriority;
  size?: "sm" | "md" | "lg";
}) {
  const color =
    priority === "hot" ? "#C4320A" : priority === "warm" ? "#B54708" : "#667085";
  const dimensions =
    size === "sm" ? "h-10 w-10" : size === "lg" ? "h-16 w-16" : "h-12 w-12";
  const inset = size === "sm" ? "inset-[3px]" : "inset-[4px]";
  const text = size === "sm" ? "text-sm" : size === "lg" ? "text-xl" : "text-base";

  return (
    <div
      className={cn("relative shrink-0 rounded-full", dimensions)}
      style={{
        background: `conic-gradient(${color} ${Math.max(0, Math.min(100, score)) * 3.6}deg, #E7ECE9 0deg)`,
      }}
      aria-label={`Lead score ${score} out of 100`}
    >
      <div
        className={cn(
          "absolute flex items-center justify-center rounded-full bg-white font-serif font-semibold tabular-nums text-ppf-green",
          inset,
          text,
        )}
      >
        {score}
      </div>
    </div>
  );
}

function priorityForDisplay(score: number): LeadPriority {
  if (score >= 75) return "hot";
  if (score >= 50) return "warm";
  return "cold";
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
      <div className="min-w-0 max-w-3xl">
        {eyebrow ? (
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-ppf-mid">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="font-serif text-[clamp(1.8rem,3vw,2.55rem)] leading-[1.08] tracking-[-0.02em] text-ppf-green">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink/65">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}

export function Panel({
  children,
  title,
  eyebrow,
  action,
  className,
  bodyClassName,
}: {
  children: ReactNode;
  title?: string;
  eyebrow?: string;
  action?: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("border border-line bg-white", className)}>
      {title || eyebrow || action ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <div>
            {eyebrow ? (
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ppf-mid">
                {eyebrow}
              </p>
            ) : null}
            {title ? (
              <h2 className="font-serif text-lg leading-snug text-ppf-green">
                {title}
              </h2>
            ) : null}
          </div>
          {action}
        </div>
      ) : null}
      <div className={cn("p-4 sm:p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

export function StatCard({
  label,
  value,
  detail,
  icon,
  tone = "default",
}: {
  label: string;
  value: string | number;
  detail?: string;
  icon?: ReactNode;
  tone?: "default" | "hot" | "positive" | "warning";
}) {
  return (
    <div
      className={cn(
        "border border-line bg-white p-4",
        tone === "hot" && "border-[#FECDCA]",
        tone === "positive" && "border-[#ABEFC6]",
        tone === "warning" && "border-[#FEDF89]",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/50">
          {label}
        </p>
        {icon ? (
          <span
            className={cn(
              "text-ppf-mid",
              tone === "hot" && "text-[#B42318]",
              tone === "warning" && "text-[#B54708]",
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <p className="mt-2 font-serif text-3xl leading-none text-ppf-green tabular-nums">
        {value}
      </p>
      {detail ? (
        <p className="mt-2 text-xs leading-relaxed text-ink/55">{detail}</p>
      ) : null}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center border border-dashed border-line bg-[#FAFBF9] px-6 py-10 text-center">
      {icon ? <div className="mb-3 text-ppf-mid">{icon}</div> : null}
      <h3 className="font-serif text-lg text-ppf-green">{title}</h3>
      {description ? (
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-ink/60">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn("animate-pulse rounded-[2px] bg-ink/[0.07]", className)}
      aria-hidden="true"
    />
  );
}

export const inputClass =
  "h-9 w-full rounded-[3px] border border-line bg-white px-3 text-sm text-ink placeholder:text-ink/40 focus:border-ppf-mid focus:outline-none focus:ring-2 focus:ring-ppf-mid/20";

export const labelClass =
  "mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55";

export const selectClass = `${inputClass} pr-8`;
