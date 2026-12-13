import Image from "next/image";
import { MapPin } from "lucide-react";
import type { TeamMember } from "@/lib/content/team";

function Meta({ member }: { member: TeamMember }) {
  return (
    <>
      <p className="mt-3 text-[length:var(--text-sm)] leading-relaxed text-ink/75">
        {member.experienceSummary}
      </p>
      <p className="mt-3 text-[length:var(--text-sm)] leading-relaxed text-ink/75">
        <span className="font-semibold text-ppf-green">Specialisms: </span>
        {member.focus.join(", ")}
      </p>
    </>
  );
}

function Location({ member }: { member: TeamMember }) {
  if (!member.location) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 font-sans text-[length:var(--text-sm)] font-medium text-ink/70">
      <MapPin className="h-3.5 w-3.5 text-ppf-ink" aria-hidden="true" />
      {member.location}
    </span>
  );
}

export function TeamFeatureCard({ member }: { member: TeamMember }) {
  return (
    <article className="grid overflow-clip border border-line bg-white lg:grid-cols-12">
      <div className="flex flex-col justify-between gap-6 border-line bg-cream/40 p-6 sm:p-9 lg:col-span-4 lg:border-r">
        <div className="border-l-2 border-ppf-mid pl-5">
          <h2 className="font-serif text-[length:var(--text-heading)] leading-[1.1] text-ppf-green">
            {member.name}
          </h2>
          <p className="mt-1.5 font-sans text-[length:var(--text-sm)] font-semibold text-ppf-ink">
            {member.role}
          </p>
          <div className="mt-2">
            <Location member={member} />
          </div>
          <Meta member={member} />
        </div>
      </div>

      <div className="space-y-4 p-6 text-[length:var(--text-body)] leading-[1.68] text-ink/80 sm:p-9 lg:col-span-8">
        {member.bio.map((paragraph) => (
          <p key={paragraph} className="max-w-[65ch]">{paragraph}</p>
        ))}
      </div>
    </article>
  );
}

export function TeamCard({ member }: { member: TeamMember }) {
  return (
    <article className="flex h-full flex-col overflow-clip border border-line bg-white">
      <div className="relative aspect-[4/5] w-full overflow-clip bg-[#EDF3F1]">
        {member.image ? (
          <Image
            src={member.image.src}
            alt={member.image.alt}
            fill
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            className="object-cover object-top"
          />
        ) : (
          <div className="grid h-full place-items-center">
            <span
              className="font-serif text-[length:var(--text-heading)] leading-none text-ppf-green/75"
              aria-hidden="true"
            >
              {member.initials}
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-serif text-[length:var(--text-body)] font-semibold text-ppf-green">
              {member.name}
            </h2>
            <p className="mt-1 font-sans text-[length:var(--text-sm)] font-semibold text-ppf-ink">
              {member.role}
            </p>
          </div>
          <Location member={member} />
        </div>

        <Meta member={member} />

        <div className="mt-5 space-y-3 text-[length:var(--text-body)] leading-[1.68] text-ink/80">
          {member.bio.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
      </div>
    </article>
  );
}
