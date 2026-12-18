"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Globe2,
} from "lucide-react";
import {
  formatDateUk,
  formatMonthYear,
  formatNatureOfControl,
  formatPscKind,
} from "@/lib/leads/format";
import type {
  DirectoryPersonRow,
  OfficerDirectoryItem,
} from "@/lib/leads/types";
import { buttonClassName } from "./button-styles";
import {
  DecisionMakerPortfolioSheet,
  type SelectedDecisionMaker,
} from "./decision-maker-panel";
import { Pill } from "./ui";

function buildPersonSubtitle(row: DirectoryPersonRow): string {
  const parts: string[] = [];
  if (row.roles.length > 0) {
    parts.push(row.roles.map((r) => r.replace(/-/g, " ")).join(", "));
  }
  if (row.isPsc) {
    parts.push(formatPscKind(row.pscKind));
  }
  if (row.countryOfResidence || row.nationality) {
    parts.push(row.countryOfResidence || row.nationality || "");
  }
  return parts.filter(Boolean).join(" · ");
}

function isInteractiveTarget(event: MouseEvent<HTMLElement>): boolean {
  return (
    event.target instanceof Element &&
    Boolean(event.target.closest("a, button"))
  );
}

export function PeopleDirectoryTable({
  people,
  savedIdByNumber,
}: {
  people: DirectoryPersonRow[];
  savedIdByNumber: Record<string, number>;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<SelectedDecisionMaker | null>(null);
  const [activeRow, setActiveRow] = useState<DirectoryPersonRow | null>(null);

  function openPerson(row: DirectoryPersonRow) {
    setActiveRow(row);
    setSelected({
      officerId: row.officerId ?? undefined,
      name: row.name,
      subtitle: buildPersonSubtitle(row) || undefined,
      sourceKind: row.isOfficer ? "officer" : "psc",
    });
    setOpen(true);
  }

  return (
    <>
      <div className="overflow-x-auto border border-line bg-white">
        <table className="w-full min-w-[820px] border-collapse text-left">
          <thead>
            <tr className="border-b border-line bg-[#FAFBF9] text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/55">
              <th scope="col" className="px-4 py-3 sm:px-5">
                Individual
              </th>
              <th scope="col" className="px-4 py-3">
                Role &amp; control
              </th>
              <th scope="col" className="px-4 py-3">
                Company
              </th>
              <th scope="col" className="px-4 py-3">
                Residency
              </th>
              <th scope="col" className="px-4 py-3">
                Appointed / notified
              </th>
              <th scope="col" className="px-4 py-3 text-right sm:px-5">
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {people.map((row) => {
              const dobLabel = formatMonthYear(row.dateOfBirth);
              const primaryCompany = row.companies[0];
              const extraCompanyCount = Math.max(0, row.companies.length - 1);
              const savedId = primaryCompany
                ? (savedIdByNumber[primaryCompany.companyNumber] ?? null)
                : null;
              const residencyLabel =
                row.countryOfResidence || row.nationality || null;
              const visibleNatures = row.naturesOfControl.slice(0, 2);
              const extraNaturesCount = Math.max(
                0,
                row.naturesOfControl.length - 2,
              );

              return (
                <tr
                  key={row.key}
                  onClick={(event) => {
                    if (isInteractiveTarget(event)) return;
                    openPerson(row);
                  }}
                  className="cursor-pointer transition-colors hover:bg-ppf-wash/35"
                >
                  <td className="px-4 py-3.5 align-top sm:px-5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openPerson(row)}
                        className="text-left text-[13.5px] font-semibold text-ppf-green underline decoration-ppf-mid/40 decoration-1 underline-offset-2 transition-colors hover:text-ppf-mid hover:decoration-ppf-mid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ppf-mid/40"
                      >
                        {row.name}
                      </button>
                      {row.isDemo ? (
                        <Pill tone="warning" className="text-[10px]">
                          Demo
                        </Pill>
                      ) : null}
                    </div>
                    {row.occupation || dobLabel || row.identificationSummary ? (
                      <p className="mt-1 text-[11px] text-ink/55">
                        {[
                          row.occupation,
                          dobLabel ? `Born ${dobLabel}` : null,
                          row.identificationSummary,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    ) : null}
                  </td>

                  <td className="px-4 py-3.5 align-top">
                    <div className="flex flex-wrap gap-1">
                      {row.roles.map((role) => (
                        <Pill
                          key={role}
                          tone="neutral"
                          className="capitalize"
                        >
                          {role.replace(/-/g, " ")}
                        </Pill>
                      ))}
                      {row.isPsc ? (
                        <Pill tone="info">{formatPscKind(row.pscKind)}</Pill>
                      ) : null}
                      {!row.active ? (
                        <Pill tone="neutral">Inactive</Pill>
                      ) : null}
                    </div>
                    {visibleNatures.length > 0 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {visibleNatures.map((nature) => (
                          <Pill
                            key={nature}
                            tone="neutral"
                            className="text-[10px]"
                          >
                            {formatNatureOfControl(nature)}
                          </Pill>
                        ))}
                        {extraNaturesCount > 0 ? (
                          <Pill tone="neutral" className="text-[10px]">
                            +{extraNaturesCount}
                          </Pill>
                        ) : null}
                      </div>
                    ) : null}
                  </td>

                  <td className="px-4 py-3.5 align-top">
                    {primaryCompany ? (
                      <div>
                        <p className="text-xs font-semibold text-ppf-green">
                          {primaryCompany.companyName}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-ink/55">
                          <span className="font-mono text-[10.5px]">
                            {primaryCompany.companyNumber}
                          </span>
                          {primaryCompany.companyStatus ? (
                            <Pill
                              tone={
                                primaryCompany.companyStatus.toLowerCase() ===
                                "active"
                                  ? "positive"
                                  : "neutral"
                              }
                              className="text-[10px]"
                            >
                              {primaryCompany.companyStatus}
                            </Pill>
                          ) : null}
                          {extraCompanyCount > 0 ? (
                            <Pill tone="info" className="text-[10px]">
                              +{extraCompanyCount} more
                            </Pill>
                          ) : null}
                          {(primaryCompany.outstandingChargesCount ?? 0) > 0 ? (
                            <Pill
                              tone="warning"
                              className="text-[10px] tabular-nums"
                            >
                              {primaryCompany.outstandingChargesCount} outstanding charge
                              {primaryCompany.outstandingChargesCount === 1
                                ? ""
                                : "s"}
                            </Pill>
                          ) : null}
                          {savedId ? (
                            <Link
                              href={`/leads/pipeline/${savedId}`}
                              className="inline-flex items-center gap-1 rounded-full border border-[#ABEFC6] bg-[#ECFDF3] px-2 py-0.5 text-[10px] font-semibold text-[#067647] hover:bg-[#D1FADF]"
                            >
                              <Check className="h-2.5 w-2.5" aria-hidden="true" />
                              In pipeline
                            </Link>
                          ) : null}
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs text-ink/45">—</span>
                    )}
                  </td>

                  <td className="px-4 py-3.5 align-top">
                    {residencyLabel ? (
                      <Pill tone={row.isNonUk ? "positive" : "neutral"}>
                        {row.isNonUk ? (
                          <Globe2 className="h-3 w-3" aria-hidden="true" />
                        ) : null}
                        {residencyLabel}
                      </Pill>
                    ) : (
                      <span className="text-xs text-ink/45">—</span>
                    )}
                  </td>

                  <td className="px-4 py-3.5 align-top">
                    <p className="text-xs text-ink/75 tabular-nums">
                      {row.latestDate ? formatDateUk(row.latestDate) : "—"}
                    </p>
                    {row.appointmentCount != null ? (
                      <div className="mt-1">
                        <Pill
                          tone={
                            row.appointmentCount >= 3 ? "positive" : "neutral"
                          }
                          className="text-[10.5px] tabular-nums"
                        >
                          {row.appointmentCount} appt
                          {row.appointmentCount === 1 ? "" : "s"}
                        </Pill>
                      </div>
                    ) : null}
                  </td>

                  <td className="px-4 py-3.5 text-right align-top sm:px-5">
                    <button
                      type="button"
                      onClick={() => openPerson(row)}
                      className={buttonClassName({
                        variant: "secondary",
                        size: "sm",
                      })}
                    >
                      Companies
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <DecisionMakerPortfolioSheet
        open={open}
        onOpenChange={setOpen}
        selected={selected}
        onSelectPerson={setSelected}
        companyNumber={activeRow?.primaryCompanyNumber}
        companyName={activeRow?.primaryCompanyName}
        matchedCompanies={activeRow?.companies}
        isDemo={activeRow?.isDemo ?? false}
      />
    </>
  );
}

export function OfficerDirectoryTable({
  items,
}: {
  items: OfficerDirectoryItem[];
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<SelectedDecisionMaker | null>(null);
  const [isDemo, setIsDemo] = useState(false);

  function openOfficerItem(item: OfficerDirectoryItem) {
    setIsDemo(item.isDemo);
    setSelected({
      officerId: item.officerId ?? undefined,
      name: item.name,
      subtitle: item.description ?? undefined,
      sourceKind: "officer",
    });
    setOpen(true);
  }

  return (
    <>
      <div className="overflow-x-auto border border-line bg-white">
        <table className="w-full min-w-[740px] border-collapse text-left">
          <thead>
            <tr className="border-b border-line bg-[#FAFBF9] text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/55">
              <th scope="col" className="px-4 py-3 sm:px-5">
                Individual
              </th>
              <th scope="col" className="px-4 py-3">
                Date of birth
              </th>
              <th scope="col" className="px-4 py-3">
                Address / companies
              </th>
              <th scope="col" className="px-4 py-3">
                Appointments
              </th>
              <th scope="col" className="px-4 py-3 text-right sm:px-5">
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {items.map((item, idx) => {
              const dobLabel = formatMonthYear(item.dateOfBirth);
              return (
                <tr
                  key={`${item.officerId ?? item.name}-${idx}`}
                  onClick={(event) => {
                    if (isInteractiveTarget(event)) return;
                    openOfficerItem(item);
                  }}
                  className="cursor-pointer transition-colors hover:bg-ppf-wash/35"
                >
                  <td className="px-4 py-3.5 align-top sm:px-5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openOfficerItem(item)}
                        className="text-left text-[13.5px] font-semibold text-ppf-green underline decoration-ppf-mid/40 decoration-1 underline-offset-2 transition-colors hover:text-ppf-mid hover:decoration-ppf-mid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ppf-mid/40"
                      >
                        {item.name}
                      </button>
                      {item.isDemo ? (
                        <Pill tone="warning" className="text-[10px]">
                          Demo
                        </Pill>
                      ) : null}
                    </div>
                    {item.description ? (
                      <p className="mt-1 text-[11px] text-ink/55">
                        {item.description}
                      </p>
                    ) : null}
                  </td>

                  <td className="px-4 py-3.5 align-top text-xs text-ink/75 tabular-nums">
                    {dobLabel || "—"}
                  </td>

                  <td className="px-4 py-3.5 align-top">
                    {item.addressSnippet ? (
                      <p className="text-xs text-ink/70">
                        {item.addressSnippet}
                      </p>
                    ) : null}
                    {item.demoCompanies && item.demoCompanies.length > 0 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {item.demoCompanies.map((company) => (
                          <Pill
                            key={company.companyNumber}
                            tone="info"
                            className="text-[10.5px]"
                          >
                            {company.companyName} ({company.companyNumber}) ·{" "}
                            {company.role}
                          </Pill>
                        ))}
                      </div>
                    ) : !item.addressSnippet ? (
                      <span className="text-xs text-ink/45">—</span>
                    ) : null}
                  </td>

                  <td className="px-4 py-3.5 align-top">
                    {item.appointmentCount != null ? (
                      <Pill
                        tone={
                          item.appointmentCount >= 3 ? "positive" : "neutral"
                        }
                        className="tabular-nums"
                      >
                        {item.appointmentCount} appt
                        {item.appointmentCount === 1 ? "" : "s"}
                      </Pill>
                    ) : (
                      <span className="text-xs text-ink/45">—</span>
                    )}
                  </td>

                  <td className="px-4 py-3.5 text-right align-top sm:px-5">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openOfficerItem(item)}
                        className={buttonClassName({
                          variant: "secondary",
                          size: "sm",
                        })}
                      >
                        Companies
                        <ChevronRight
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      </button>
                      {item.appointmentsUrl ? (
                        <a
                          href={item.appointmentsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={buttonClassName({
                            variant: "ghost",
                            size: "sm",
                          })}
                        >
                          CH
                          <ArrowUpRight
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        </a>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <DecisionMakerPortfolioSheet
        open={open}
        onOpenChange={setOpen}
        selected={selected}
        onSelectPerson={setSelected}
        isDemo={isDemo}
      />
    </>
  );
}
