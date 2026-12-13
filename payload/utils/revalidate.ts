/**
 * Revalidates Next.js paths safely so collection hooks work during web requests
 * without throwing when executed inside standalone CLI scripts (e.g. seeding).
 */
export async function safeRevalidatePaths(paths: string[]): Promise<void> {
  try {
    const { revalidatePath } = await import("next/cache");
    for (const target of paths) {
      if (!target) continue;
      revalidatePath(target);
    }
  } catch {
    // Ignore outside Next.js runtime / request cache lifecycle (CLI scripts).
  }
}
