import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md";

export function buttonClassName({
  variant = "primary",
  size = "md",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return cn(
    "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[3px] font-sans text-[13px] font-semibold leading-none transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ppf-mid/40 disabled:pointer-events-none disabled:opacity-55",
    size === "sm" ? "h-8 px-2.5" : "h-9 px-3.5",
    variant === "primary" &&
      "border border-ppf-green bg-ppf-green text-white hover:border-ppf-mid hover:bg-ppf-mid",
    variant === "secondary" &&
      "border border-line bg-white text-ppf-green hover:border-ppf-green/40 hover:bg-ppf-wash",
    variant === "ghost" &&
      "border border-transparent text-ppf-green hover:bg-ppf-wash",
    variant === "danger" &&
      "border border-[#B42318]/25 bg-white text-[#B42318] hover:bg-[#FEF3F2]",
    className,
  );
}
