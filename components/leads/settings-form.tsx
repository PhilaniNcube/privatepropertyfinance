"use client";

import { useActionState } from "react";
import {
  saveLeadSettingsAction,
  type SettingsActionState,
} from "@/app/(dashboard)/leads/actions";
import { SubmitButton } from "./submit-button";
import { buttonClassName } from "./button-styles";
import { inputClass, labelClass } from "./ui";

const initialState: SettingsActionState = { ok: false, message: "" };

export function SettingsForm({
  lenders,
  bridgeTermMonths,
  followUpLeadMonths,
}: {
  lenders: string[];
  bridgeTermMonths: number;
  followUpLeadMonths: number;
}) {
  const [state, formAction] = useActionState(
    saveLeadSettingsAction,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-5">
      <div>
        <label htmlFor="bridging-lenders" className={labelClass}>
          Bridging / short-term lender watchlist
        </label>
        <textarea
          id="bridging-lenders"
          name="lenders"
          rows={10}
          required
          defaultValue={lenders.join("\n")}
          className={`${inputClass} h-auto min-h-[220px] resize-y py-2 font-mono text-[12.5px] leading-relaxed`}
          placeholder="One lender name per line"
        />
        <p className="mt-1.5 text-[11px] leading-relaxed text-ink/55">
          Matched case-insensitively (substring match) against the{" "}
          <code className="rounded bg-[#F4F5F2] px-1 py-0.5 text-[10px]">
            persons_entitled
          </code>{" "}
          names on each company charge. One lender per line.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="bridge-term" className={labelClass}>
            Typical bridge term (months)
          </label>
          <input
            id="bridge-term"
            name="bridgeTermMonths"
            type="number"
            min={1}
            max={60}
            step={1}
            required
            defaultValue={bridgeTermMonths}
            className={inputClass}
          />
          <p className="mt-1.5 text-[11px] leading-relaxed text-ink/55">
            Used to estimate maturity from the charge creation date.
          </p>
        </div>
        <div>
          <label htmlFor="follow-up-lead" className={labelClass}>
            Follow-up lead time (months before maturity)
          </label>
          <input
            id="follow-up-lead"
            name="followUpLeadMonths"
            type="number"
            min={0}
            max={23}
            step={1}
            required
            defaultValue={followUpLeadMonths}
            className={inputClass}
          />
          <p className="mt-1.5 text-[11px] leading-relaxed text-ink/55">
            Opens the exit window in scoring this many months before estimated
            maturity (research suggests 3–4 months).
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p
          role="status"
          className={
            state.message
              ? state.ok
                ? "text-xs font-medium text-[#067647]"
                : "text-xs font-medium text-[#B42318]"
              : "text-xs text-ink/50"
          }
        >
          {state.message ||
            "Changes apply to new discoveries and re-saved leads."}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="reset"
            className={buttonClassName({ variant: "ghost" })}
          >
            Reset form
          </button>
          <SubmitButton pendingText="Saving settings…">
            Save watchlist
          </SubmitButton>
        </div>
      </div>
    </form>
  );
}
