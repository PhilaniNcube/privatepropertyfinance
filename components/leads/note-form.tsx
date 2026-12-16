"use client";

import { useActionState, useEffect, useRef } from "react";
import { addLeadNoteAction, type NoteActionState } from "@/app/(dashboard)/leads/actions";
import { SubmitButton } from "./submit-button";
import { inputClass, labelClass } from "./ui";

const initialState: NoteActionState = { ok: false, message: "" };

export function NoteForm({ leadId }: { leadId: number }) {
  const [state, formAction] = useActionState(
    addLeadNoteAction.bind(null, leadId),
    initialState,
  );
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="space-y-3">
      <div>
        <label htmlFor="lead-note" className={labelClass}>
          Add a note to the activity timeline
        </label>
        <textarea
          id="lead-note"
          name="note"
          rows={3}
          required
          maxLength={2000}
          className={`${inputClass} h-auto min-h-[84px] resize-y py-2`}
          placeholder="Call notes, broker feedback, documents requested, next step…"
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p
          className={
            state.message
              ? state.ok
                ? "text-xs font-medium text-[#067647]"
                : "text-xs font-medium text-[#B42318]"
              : "text-[11px] text-ink/45"
          }
          role="status"
        >
          {state.message || "Notes are saved against this lead for the whole team."}
        </p>
        <SubmitButton pendingText="Saving note…" variant="secondary">
          Add note
        </SubmitButton>
      </div>
    </form>
  );
}
