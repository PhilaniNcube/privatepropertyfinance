"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function NextPagePrefetcher({ href }: { href: string | null }) {
  const router = useRouter();

  useEffect(() => {
    if (!href) return;
    router.prefetch(href, { kind: "full" });
  }, [href, router]);

  return null;
}
