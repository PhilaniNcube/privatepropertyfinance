import config from "@payload-config";
import { getPayload } from "payload";
import { z } from "zod";
import { getDecisionMakerPortfolio } from "@/lib/leads/decision-maker";
import { getLeadSettings } from "@/lib/leads/store";

const querySchema = z
  .object({
    officerId: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{4,80}$/, "Invalid officerId format")
      .optional(),
    name: z.string().trim().min(1).max(200).optional(),
    companyNumber: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9-]{2,20}$/, "Invalid companyNumber format")
      .optional(),
    demo: z.enum(["true", "false", "1", "0"]).optional(),
  })
  .refine((data) => Boolean(data.officerId || data.name), {
    message: "Either officerId or name is required.",
  });

export async function GET(request: Request) {
  const payload = await getPayload({ config });
  let user: unknown = null;
  try {
    const auth = await payload.auth({ headers: request.headers });
    user = auth.user;
  } catch {
    user = null;
  }
  if (!user) {
    return Response.json(
      { ok: false, error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const url = new URL(request.url);
  const rawParams = {
    officerId: url.searchParams.get("officerId") || undefined,
    name: url.searchParams.get("name") || undefined,
    companyNumber: url.searchParams.get("companyNumber") || undefined,
    demo: url.searchParams.get("demo") || undefined,
  };

  const parsed = querySchema.safeParse(rawParams);
  if (!parsed.success) {
    return Response.json(
      {
        ok: false,
        error:
          parsed.error.issues[0]?.message ?? "Invalid decision maker query.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { settings } = await getLeadSettings();
  const isDemo =
    parsed.data.demo === "true" || parsed.data.demo === "1";

  const result = await getDecisionMakerPortfolio(
    {
      officerId: parsed.data.officerId,
      name: parsed.data.name,
      companyNumber: parsed.data.companyNumber,
      isDemo,
    },
    settings,
  );

  const status = result.ok
    ? 200
    : result.status === 429
      ? 429
      : result.status === 400
        ? 400
        : result.status === 404
          ? 404
          : 502;

  return Response.json(result, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
