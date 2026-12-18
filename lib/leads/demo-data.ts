import {
  addMonthsIso,
  daysAgoIso,
  isNonUkLocation,
  normaliseOfficeKey,
  todayIso,
} from "./format";
import {
  buildExitWindowSummary,
  enrichCharges,
  selectPrimaryCharge,
  selectRefinanceCharge,
  type RawChargeInput,
} from "./scoring";
import type {
  ChargeSummary,
  LeadFinderSettings,
  OfficerSummary,
  PlaybookId,
  PscSummary,
  QualifiedCompany,
} from "./types";

type DemoOfficerInput = {
  name: string;
  role: string;
  appointedOn?: string;
  nationality?: string;
  countryOfResidence?: string;
  occupation?: string;
  appointmentCount: number;
};

type DemoPscInput = {
  name: string;
  kind: string;
  countryOfResidence?: string;
  nationality?: string;
  naturesOfControl: string[];
  notifiedOn?: string;
};

export type DemoRecord = {
  search: {
    companyNumber: string;
    companyName: string;
    companyStatus: string;
    companyType: string;
    incorporatedAt: string;
    registeredOffice: string;
    sicCodes: string[];
    accountsCategory?: string;
    playbooks: PlaybookId[];
  };
  officers: DemoOfficerInput[];
  pscs: DemoPscInput[];
  charges: RawChargeInput[];
};

export function buildDemoRecords(now: Date = new Date()): DemoRecord[] {
  const iso = (daysAgo: number) => daysAgoIso(daysAgo, now);
  const monthsAgo = (months: number, extraDays = 0) =>
    daysAgoIso(extraDays, new Date(`${addMonthsIso(todayIso(now), -months)}T00:00:00.000Z`));

  return [
    {
      search: {
        companyNumber: "DEMO0001",
        companyName: "Ardwick Wharf Developments Ltd",
        companyStatus: "active",
        companyType: "ltd",
        incorporatedAt: iso(24),
        registeredOffice: "12 Brazennose Street, Manchester, M2 5AS",
        sicCodes: ["41100", "41202"],
        playbooks: ["development-finance"],
      },
      officers: [
        {
          name: "James Whitfield",
          role: "director",
          appointedOn: iso(24),
          nationality: "British",
          countryOfResidence: "United Kingdom",
          occupation: "Property developer",
          appointmentCount: 7,
        },
        {
          name: "Laila Al-Mansoori",
          role: "director",
          appointedOn: iso(24),
          nationality: "Emirati",
          countryOfResidence: "United Arab Emirates",
          occupation: "Investor",
          appointmentCount: 3,
        },
        {
          name: "Priya Shah",
          role: "secretary",
          appointedOn: iso(24),
          nationality: "British",
          countryOfResidence: "United Kingdom",
          occupation: "Accountant",
          appointmentCount: 2,
        },
      ],
      pscs: [
        {
          name: "James Whitfield",
          kind: "individual-person-with-significant-control",
          countryOfResidence: "United Kingdom",
          nationality: "British",
          naturesOfControl: ["ownership-of-shares-75-to-100-percent"],
          notifiedOn: iso(24),
        },
      ],
      charges: [],
    },
    {
      search: {
        companyNumber: "DEMO0002",
        companyName: "Salford Quays Living SPV Ltd",
        companyStatus: "active",
        companyType: "ltd",
        incorporatedAt: iso(78),
        registeredOffice: "Arena Court, 5 Cross Street, Manchester, M2 1AE",
        sicCodes: ["68100"],
        playbooks: ["development-finance"],
      },
      officers: [
        {
          name: "Daniel Okafor",
          role: "director",
          appointedOn: iso(78),
          nationality: "British",
          countryOfResidence: "United Kingdom",
          occupation: "Director",
          appointmentCount: 2,
        },
        {
          name: "Grace Wong",
          role: "director",
          appointedOn: iso(78),
          nationality: "Hong Konger",
          countryOfResidence: "Hong Kong",
          occupation: "Investor",
          appointmentCount: 3,
        },
      ],
      pscs: [
        {
          name: "Grace Wong",
          kind: "individual-person-with-significant-control",
          countryOfResidence: "Hong Kong",
          nationality: "Hong Konger",
          naturesOfControl: ["ownership-of-shares-25-to-50-percent"],
          notifiedOn: iso(78),
        },
      ],
      charges: [],
    },
    {
      search: {
        companyNumber: "DEMO0003",
        companyName: "Northbridge Capital (UK) Ltd",
        companyStatus: "active",
        companyType: "registered-overseas-entity",
        incorporatedAt: iso(310),
        registeredOffice: "1 Kingsway, London, WC2B 6AN",
        sicCodes: ["68100"],
        accountsCategory: "full",
        playbooks: ["foreign-national-btl"],
      },
      officers: [
        {
          name: "Chen Wei",
          role: "director",
          appointedOn: iso(310),
          nationality: "Hong Konger",
          countryOfResidence: "Hong Kong",
          occupation: "Investor",
          appointmentCount: 6,
        },
      ],
      pscs: [
        {
          name: "Chen Wei",
          kind: "individual-person-with-significant-control",
          countryOfResidence: "Hong Kong",
          nationality: "Hong Konger",
          naturesOfControl: ["ownership-of-shares-75-to-100-percent"],
          notifiedOn: iso(310),
        },
      ],
      charges: [],
    },
    {
      search: {
        companyNumber: "DEMO0004",
        companyName: "Belgravia Rentals SPV Ltd",
        companyStatus: "active",
        companyType: "ltd",
        incorporatedAt: iso(65),
        registeredOffice: "8 Cadogan Place, London, SW1X 9PU",
        sicCodes: ["68209"],
        playbooks: ["foreign-national-btl"],
      },
      officers: [
        {
          name: "Amira Haddad",
          role: "director",
          appointedOn: iso(65),
          nationality: "Lebanese",
          countryOfResidence: "United Arab Emirates",
          occupation: "Property investor",
          appointmentCount: 4,
        },
        {
          name: "Thomas Reed",
          role: "director",
          appointedOn: iso(65),
          nationality: "British",
          countryOfResidence: "United Kingdom",
          occupation: "Chartered accountant",
          appointmentCount: 1,
        },
      ],
      pscs: [
        {
          name: "Amira Haddad",
          kind: "individual-person-with-significant-control",
          countryOfResidence: "United Arab Emirates",
          nationality: "Lebanese",
          naturesOfControl: ["ownership-of-shares-75-to-100-percent"],
          notifiedOn: iso(65),
        },
      ],
      charges: [],
    },
    {
      search: {
        companyNumber: "DEMO0005",
        companyName: "Piccadilly Bridge Properties Ltd",
        companyStatus: "active",
        companyType: "ltd",
        incorporatedAt: iso(365 * 6 + 40),
        registeredOffice: "The Lexicon, 10 Mount Street, Manchester, M2 5NT",
        sicCodes: ["68100", "68209"],
        accountsCategory: "small",
        playbooks: ["bridging-refinance"],
      },
      officers: [
        {
          name: "Marcus Bell",
          role: "director",
          appointedOn: iso(365 * 6 + 40),
          nationality: "British",
          countryOfResidence: "United Kingdom",
          occupation: "Property investor",
          appointmentCount: 6,
        },
        {
          name: "Elena Rossi",
          role: "director",
          appointedOn: iso(365 * 5),
          nationality: "Italian",
          countryOfResidence: "United Kingdom",
          occupation: "Finance director",
          appointmentCount: 2,
        },
      ],
      pscs: [
        {
          name: "Marcus Bell",
          kind: "individual-person-with-significant-control",
          countryOfResidence: "United Kingdom",
          nationality: "British",
          naturesOfControl: ["ownership-of-shares-75-to-100-percent"],
          notifiedOn: iso(365 * 6 + 40),
        },
      ],
      charges: [
        {
          id: "demo-charge-0005-a",
          chargeCode: "0001",
          status: "outstanding",
          classification: "A registered charge",
          createdOn: monthsAgo(9, 2),
          deliveredOn: monthsAgo(9, 1),
          personsEntitled: ["Together Commercial Finance Ltd"],
          amountSecured: "GBP 1,250,000",
        },
        {
          id: "demo-charge-0005-b",
          chargeCode: "0002",
          status: "fully-satisfied",
          classification: "A registered charge",
          createdOn: monthsAgo(64),
          deliveredOn: monthsAgo(64),
          resolvedOn: monthsAgo(20),
          personsEntitled: ["Barclays Bank PLC"],
        },
      ],
    },
    {
      search: {
        companyNumber: "DEMO0006",
        companyName: "Deansgate Works Ltd",
        companyStatus: "active",
        companyType: "ltd",
        incorporatedAt: iso(365 * 3 + 20),
        registeredOffice: "45 Deansgate, Manchester, M3 2AY",
        sicCodes: ["41100", "68100"],
        accountsCategory: "micro-entity",
        playbooks: ["bridging-refinance"],
      },
      officers: [
        {
          name: "Sophie Lindqvist",
          role: "director",
          appointedOn: iso(365 * 3 + 20),
          nationality: "Swedish",
          countryOfResidence: "United Kingdom",
          occupation: "Developer",
          appointmentCount: 2,
        },
      ],
      pscs: [
        {
          name: "Sophie Lindqvist",
          kind: "individual-person-with-significant-control",
          countryOfResidence: "United Kingdom",
          nationality: "Swedish",
          naturesOfControl: ["ownership-of-shares-75-to-100-percent"],
          notifiedOn: iso(365 * 3 + 20),
        },
      ],
      charges: [
        {
          id: "demo-charge-0006-a",
          chargeCode: "0001",
          status: "outstanding",
          classification: "A registered charge",
          createdOn: monthsAgo(5),
          deliveredOn: monthsAgo(5),
          personsEntitled: ["Maslow Capital Partners LLP"],
          amountSecured: "GBP 2,400,000",
        },
        {
          id: "demo-charge-0006-b",
          chargeCode: "0002",
          status: "fully-satisfied",
          classification: "A registered charge",
          createdOn: monthsAgo(40),
          deliveredOn: monthsAgo(40),
          resolvedOn: monthsAgo(5),
          personsEntitled: ["Lloyds Bank plc"],
        },
      ],
    },
    {
      search: {
        companyNumber: "DEMO0007",
        companyName: "Kestrel Estates (North West) Ltd",
        companyStatus: "active",
        companyType: "ltd",
        incorporatedAt: iso(365 * 8 + 60),
        registeredOffice: "Arena Court, 5 Cross Street, Manchester, M2 1AE",
        sicCodes: ["68100", "68209"],
        accountsCategory: "small",
        playbooks: ["commercial-mortgages"],
      },
      officers: [
        {
          name: "Helen Marsh",
          role: "director",
          appointedOn: iso(365 * 8 + 60),
          nationality: "British",
          countryOfResidence: "United Kingdom",
          occupation: "Property investor",
          appointmentCount: 6,
        },
        {
          name: "Robert Chen",
          role: "secretary",
          appointedOn: iso(365 * 7),
          nationality: "British",
          countryOfResidence: "United Kingdom",
          occupation: "Accountant",
          appointmentCount: 2,
        },
      ],
      pscs: [
        {
          name: "Helen Marsh",
          kind: "individual-person-with-significant-control",
          countryOfResidence: "United Kingdom",
          nationality: "British",
          naturesOfControl: ["ownership-of-shares-75-to-100-percent"],
          notifiedOn: iso(365 * 8 + 60),
        },
      ],
      charges: [
        {
          id: "demo-charge-0007-a",
          chargeCode: "0001",
          status: "outstanding",
          classification: "A registered charge",
          createdOn: monthsAgo(46),
          deliveredOn: monthsAgo(46),
          personsEntitled: ["Lloyds Bank plc"],
          amountSecured: "GBP 3,100,000",
        },
      ],
    },
    {
      search: {
        companyNumber: "DEMO0008",
        companyName: "Meadowbank Commercial Ltd",
        companyStatus: "active",
        companyType: "ltd",
        incorporatedAt: iso(365 * 4 + 90),
        registeredOffice: "Arena Court, 5 Cross Street, Manchester, M2 1AE",
        sicCodes: ["68209", "68100"],
        accountsCategory: "dormant",
        playbooks: ["commercial-mortgages"],
      },
      officers: [
        {
          name: "Owen Price",
          role: "director",
          appointedOn: iso(365 * 4 + 90),
          nationality: "British",
          countryOfResidence: "United Kingdom",
          occupation: "Director",
          appointmentCount: 2,
        },
      ],
      pscs: [
        {
          name: "Owen Price",
          kind: "individual-person-with-significant-control",
          countryOfResidence: "United Kingdom",
          nationality: "British",
          naturesOfControl: ["ownership-of-shares-75-to-100-percent"],
          notifiedOn: iso(365 * 4 + 90),
        },
      ],
      charges: [],
    },
    {
      search: {
        companyNumber: "DEMO0009",
        companyName: "Wilmslow Gateway Developments Ltd",
        companyStatus: "active",
        companyType: "ltd",
        incorporatedAt: iso(70),
        registeredOffice: "3 Water Lane, Wilmslow, SK9 5AA",
        sicCodes: ["41202"],
        playbooks: ["development-finance"],
      },
      officers: [
        {
          name: "Rebecca Ellis",
          role: "director",
          appointedOn: iso(70),
          nationality: "British",
          countryOfResidence: "United Kingdom",
          occupation: "Builder",
          appointmentCount: 1,
        },
      ],
      pscs: [
        {
          name: "Rebecca Ellis",
          kind: "individual-person-with-significant-control",
          countryOfResidence: "United Kingdom",
          nationality: "British",
          naturesOfControl: ["ownership-of-shares-75-to-100-percent"],
          notifiedOn: iso(70),
        },
      ],
      charges: [],
    },
    {
      search: {
        companyNumber: "DEMO0010",
        companyName: "Harbour View Overseas Holdings Ltd",
        companyStatus: "active",
        companyType: "registered-overseas-entity",
        incorporatedAt: iso(820),
        registeredOffice: "20 St Andrew Square, Edinburgh, EH2 1AY",
        sicCodes: ["68209"],
        accountsCategory: "full",
        playbooks: ["foreign-national-btl"],
      },
      officers: [
        {
          name: "Nikolai Petrov",
          role: "director",
          appointedOn: iso(820),
          nationality: "Cypriot",
          countryOfResidence: "Cyprus",
          occupation: "Investor",
          appointmentCount: 2,
        },
      ],
      pscs: [
        {
          name: "Nikolai Petrov",
          kind: "individual-person-with-significant-control",
          countryOfResidence: "Cyprus",
          nationality: "Cypriot",
          naturesOfControl: ["ownership-of-shares-75-to-100-percent"],
          notifiedOn: iso(820),
        },
      ],
      charges: [],
    },
  ];
}

function officerDecisionLocation(officer: DemoOfficerInput): string | null {
  return officer.countryOfResidence || officer.nationality || null;
}

function pscDecisionLocation(psc: DemoPscInput): string | null {
  return psc.countryOfResidence || psc.nationality || null;
}

export function qualifyDemoRecord(
  record: DemoRecord,
  settings: LeadFinderSettings,
  now: Date = new Date(),
): QualifiedCompany {
  const officers: OfficerSummary[] = record.officers.map((officer) => {
    const location = officerDecisionLocation(officer);
    const slug = officer.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    return {
      id: `demo-${slug}`,
      name: officer.name,
      role: officer.role,
      appointedOn: officer.appointedOn ?? null,
      nationality: officer.nationality ?? null,
      countryOfResidence: officer.countryOfResidence ?? null,
      occupation: officer.occupation ?? null,
      isNonUk: isNonUkLocation(location) === true,
      appointmentCount: officer.appointmentCount,
      appointmentCountSource: "demo",
      active: true,
    };
  });

  const pscs: PscSummary[] = record.pscs.map((psc) => {
    const location = pscDecisionLocation(psc);
    return {
      name: psc.name,
      kind: psc.kind,
      countryOfResidence: psc.countryOfResidence ?? null,
      nationality: psc.nationality ?? null,
      isNonUk: isNonUkLocation(location) === true,
      naturesOfControl: psc.naturesOfControl,
      notifiedOn: psc.notifiedOn ?? null,
      ceasedOn: null,
    };
  });

  const charges: ChargeSummary[] = enrichCharges(
    record.charges,
    settings,
    now,
  );
  const watchlistCharge = selectPrimaryCharge(charges);
  const estimatedExitWindow = buildExitWindowSummary(
    watchlistCharge ?? selectRefinanceCharge(charges),
  );
  const activeChargeCount = charges.filter((charge) => charge.isActive).length;
  const maxAppointments = officers.reduce(
    (highest, officer) => Math.max(highest, officer.appointmentCount ?? 0),
    0,
  );
  const nonUkCountries = Array.from(
    new Set([
      ...officers
        .filter((officer) => officer.isNonUk)
        .map((officer) => officer.countryOfResidence || officer.nationality)
        .filter((value): value is string => Boolean(value)),
      ...pscs
        .filter((psc) => psc.isNonUk)
        .map((psc) => psc.countryOfResidence || psc.nationality)
        .filter((value): value is string => Boolean(value)),
    ]),
  );

  return {
    companyNumber: record.search.companyNumber,
    companyName: record.search.companyName,
    companyStatus: record.search.companyStatus,
    companyType: record.search.companyType,
    incorporatedAt: record.search.incorporatedAt,
    registeredOffice: record.search.registeredOffice,
    registeredOfficeKey: normaliseOfficeKey(record.search.registeredOffice),
    sicCodes: record.search.sicCodes,
    accountsCategory: record.search.accountsCategory ?? null,
    officers,
    pscs,
    charges,
    nonUkResidency: nonUkCountries.length > 0,
    nonUkCountries,
    serialDeveloper: maxAppointments >= 3,
    maxAppointments,
    activeChargeCount,
    watchlistCharge,
    estimatedExitWindow,
    source: "demo",
    isDemo: true,
  };
}
