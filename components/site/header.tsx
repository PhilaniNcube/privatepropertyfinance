"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Phone, ChevronDown, ArrowUpRight } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Logo } from "./logo";
import { NAV_LINKS, SITE } from "@/lib/content/site";

export default function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const isHome = pathname === "/";
  const transparentHero = isHome && !scrolled;

  const isLinkActive = (
    href: string,
    children?: ReadonlyArray<{ href: string }>,
  ) =>
    pathname === href ||
    pathname.startsWith(`${href}/`) ||
    Boolean(children?.some((child) => pathname === child.href));

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,box-shadow] duration-200 ease-out-expo ${
        transparentHero
          ? "border-b border-transparent bg-transparent"
          : scrolled
            ? "border-b border-line bg-cream/95 shadow-[0_1px_18px_rgba(0,51,46,0.07)] backdrop-blur-md"
            : "border-b border-line/60 bg-cream/95 backdrop-blur-md"
      }`}
    >
      <div className="container-ppf flex h-20 items-center justify-between gap-4 2xl:gap-6">
        <Logo variant={transparentHero ? "light" : "dark"} className="shrink-0" />

        <nav aria-label="Main navigation" className="hidden items-center gap-5 xl:flex 2xl:gap-6">
          {NAV_LINKS.map((link) => {
            const isActive = isLinkActive(link.href, link.children);
            return link.children ? (
              <div key={link.href} className="group relative">
                <Link
                  href={link.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex items-center gap-1 whitespace-nowrap py-2 font-sans text-[length:var(--text-sm)] font-medium transition-colors duration-180 ${
                    transparentHero
                      ? isActive
                        ? "text-ppf-soft"
                        : "text-cream hover:text-ppf-soft"
                      : isActive
                        ? "text-ppf-ink"
                        : "text-ppf-green hover:text-ppf-mid"
                  }`}
                >
                  {link.label}
                  <ChevronDown
                    className="h-3.5 w-3.5 transition-transform duration-180 ease-out-expo group-hover:rotate-180"
                    aria-hidden="true"
                  />
                </Link>
                <div className="invisible absolute left-1/2 top-full z-50 w-72 -translate-x-1/2 translate-y-1 pt-3 opacity-0 transition-[opacity,transform,visibility] duration-200 ease-out-expo group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100">
                  <div className="border border-line bg-white p-2 shadow-[0_20px_50px_rgba(0,51,46,0.14)]">
                    {link.children.map((child) => {
                      const isChildActive = pathname === child.href;
                      return (
                        <Link
                          key={child.href}
                          href={child.href}
                          aria-current={isChildActive ? "page" : undefined}
                          className={`block px-4 py-3 font-sans text-[length:var(--text-sm)] transition-colors hover:bg-cream hover:text-ppf-green ${
                            isChildActive
                              ? "font-semibold text-ppf-green"
                              : "text-ink/85"
                          }`}
                        >
                          {child.label}
                        </Link>
                      );
                    })}
                    <Link
                      href="/services"
                      className="mt-1 flex items-center justify-between border-t border-line px-4 py-3 font-sans text-[length:var(--text-sm)] font-semibold text-ppf-ink transition-colors hover:bg-cream"
                    >
                      All services
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </div>
            ) : (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive ? "page" : undefined}
                className={`whitespace-nowrap py-2 font-sans text-[length:var(--text-sm)] font-medium transition-colors duration-180 ${
                  transparentHero
                    ? isActive
                      ? "text-ppf-soft"
                      : "text-cream hover:text-ppf-soft"
                    : isActive
                      ? "text-ppf-ink"
                      : "text-ppf-green hover:text-ppf-mid"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-4 xl:flex 2xl:gap-5">
          <a
            href={`tel:${SITE.phoneHref}`}
            className={`group flex items-center gap-2 whitespace-nowrap font-sans text-[length:var(--text-sm)] font-medium tabular-nums transition-colors duration-180 ${
              transparentHero
                ? "text-cream hover:text-ppf-soft"
                : "text-ppf-green hover:text-ppf-mid"
            }`}
          >
            <Phone
              className={`h-4 w-4 ${transparentHero ? "text-ppf-soft" : "text-ppf-ink"}`}
              aria-hidden="true"
            />
            {SITE.phone}
          </a>
          <Link
            href="/contact-us#enquiry-form"
            className={`${
              transparentHero ? "btn-light" : "btn-primary"
            } min-h-11 whitespace-nowrap px-4 py-2.5 text-[length:var(--text-sm)]`}
          >
            Start an enquiry
          </Link>
        </div>

        <div className="flex items-center gap-2 xl:hidden">
          <a
            href={`tel:${SITE.phoneHref}`}
            aria-label={`Call ${SITE.phone}`}
            className={`grid h-11 w-11 place-items-center border transition-colors duration-180 ${
              transparentHero
                ? "border-cream/35 bg-[#002420]/45 text-cream backdrop-blur-sm"
                : "border-line text-ppf-green"
            }`}
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
          </a>
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Open menu"
                className={`grid h-11 w-11 place-items-center border transition-colors duration-180 ${
                  transparentHero
                    ? "border-cream/35 bg-[#002420]/55 text-cream backdrop-blur-sm"
                    : "border-ppf-green bg-ppf-green text-cream"
                }`}
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
            </SheetTrigger>
            <SheetContent
              side="right"
              className="w-full max-w-sm border-l border-line bg-cream p-0"
            >
              <SheetHeader className="border-b border-line px-6 py-5 text-left">
                <SheetTitle className="sr-only">Menu</SheetTitle>
                <Logo />
              </SheetHeader>
              <nav aria-label="Mobile navigation" className="flex h-[calc(100vh-6rem)] flex-col justify-between overflow-y-auto px-6 py-8">
                <ul className="space-y-1">
                  {NAV_LINKS.map((link) => {
                    const isActive = isLinkActive(link.href, link.children);
                    return (
                      <li key={link.href} className="border-b border-line/70 py-1">
                        <Link
                          href={link.href}
                          aria-current={isActive ? "page" : undefined}
                          className={`block py-2 font-serif text-[length:var(--text-body)] font-medium ${
                            isActive ? "text-ppf-ink" : "text-ppf-green"
                          }`}
                        >
                          {link.label}
                        </Link>
                        {link.children ? (
                          <ul className="mb-3 space-y-1 pl-1">
                            {link.children.map((child) => {
                              const isChildActive = pathname === child.href;
                              return (
                                <li key={child.href}>
                                  <Link
                                    href={child.href}
                                    aria-current={isChildActive ? "page" : undefined}
                                    className={`block py-1.5 font-sans text-[length:var(--text-sm)] ${
                                      isChildActive
                                        ? "font-semibold text-ppf-green"
                                        : "text-ink/75"
                                    }`}
                                  >
                                    {child.label}
                                  </Link>
                                </li>
                              );
                            })}
                          </ul>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-8 space-y-4">
                  <a href={`tel:${SITE.phoneHref}`} className="btn-primary w-full tabular-nums">
                    Call {SITE.phone}
                  </a>
                  <Link href="/contact-us#enquiry-form" className="btn-outline w-full">
                    Discuss your finance requirements
                  </Link>
                  <p className="text-center font-sans text-[length:var(--text-sm)] leading-relaxed text-ink/70">
                    {SITE.hours}
                    <br />
                    {SITE.email}
                  </p>
                </div>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
