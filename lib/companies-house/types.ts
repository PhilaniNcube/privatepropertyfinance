export type CompaniesHouseAddress = {
  care_of?: string;
  po_box?: string;
  premises?: string;
  address_line_1?: string;
  address_line_2?: string;
  locality?: string;
  region?: string;
  postal_code?: string;
  country?: string;
};

export type AdvancedSearchParams = {
  company_name?: string;
  company_number?: string;
  company_status?: string;
  company_type?: string;
  sic_codes?: string;
  location?: string;
  incorporated_from?: string;
  incorporated_to?: string;
  start_index?: number;
  size?: number;
};

export type AdvancedSearchCompanyItem = {
  company_name?: string;
  company_number?: string;
  company_status?: string;
  company_type?: string;
  date_of_creation?: string;
  date_of_cessation?: string;
  registered_office_address?: CompaniesHouseAddress;
  sic_codes?: string[];
  jurisdiction?: string;
  address?: CompaniesHouseAddress & { snippet?: string };
};

export type AdvancedSearchResponse = {
  items?: AdvancedSearchCompanyItem[];
  total_results?: number;
  start_index?: number;
  page_number?: number;
  items_per_page?: number;
};

export type CompanyProfile = {
  company_name?: string;
  company_number?: string;
  company_status?: string;
  type?: string;
  date_of_creation?: string;
  jurisdiction?: string;
  registered_office_address?: CompaniesHouseAddress;
  sic_codes?: string[];
  has_charges?: boolean;
  has_insolvency_history?: boolean;
  accounts?: {
    accounting_reference_date?: { day?: string; month?: string };
    last_accounts?: {
      made_up_to?: string;
      type?: string;
      period_start_on?: string;
      period_end_on?: string;
    };
    next_accounts?: {
      due_on?: string;
      overdue?: boolean;
      period_start_on?: string;
      period_end_on?: string;
    };
    next_made_up_to?: string;
    overdue?: boolean;
    category?: string;
  };
};

export type OfficerItem = {
  name?: string;
  officer_role?: string;
  appointed_on?: string;
  resigned_on?: string;
  nationality?: string;
  country_of_residence?: string;
  occupation?: string;
  address?: CompaniesHouseAddress;
  links?: {
    officer?: {
      appointments?: string;
    };
  };
};

export type OfficersResponse = {
  items?: OfficerItem[];
  total_results?: number;
  active_count?: number;
  resigned_count?: number;
};

export type PscItem = {
  name?: string;
  kind?: string;
  natures_of_control?: string[];
  notified_on?: string;
  ceased_on?: string;
  country_of_residence?: string;
  nationality?: string;
  address?: CompaniesHouseAddress;
  identification?: {
    country_registered?: string;
    legal_authority?: string;
    legal_form?: string;
    place_registered?: string;
    registration_number?: string;
  };
  links?: {
    self?: string;
    statement?: string;
  };
};

export type PscsResponse = {
  items?: PscItem[];
  total_results?: number;
  active_count?: number;
  ceased_count?: number;
};

export type ChargeItem = {
  id?: string;
  charge_code?: string;
  classification?: {
    description?: string;
    type?: string;
  };
  status?: string;
  created_on?: string;
  delivered_on?: string;
  resolved_on?: string;
  amount_secured?: string;
  particulars?: {
    description?: string;
    contains_floating_charge?: boolean;
    contains_fixed_charge?: boolean;
    floating_charge_covers_all?: boolean;
    contains_negative_pledge?: boolean;
  };
  persons_entitled?: Array<{
    name?: string;
  }>;
  transactions?: Array<{
    filing_type?: string;
    description?: string;
    delivered_on?: string;
    status?: string;
    links?: { filing?: string };
  }>;
};

export type ChargesResponse = {
  items?: ChargeItem[];
  total_results?: number;
};

export type OfficerAppointmentsResponse = {
  total_results?: number;
  items?: Array<{
    appointed_on?: string;
    resigned_on?: string;
    company_number?: string;
    company_name?: string;
    company_status?: string;
    officer_role?: string;
  }>;
};
