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
  company_name_includes?: string;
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
  hits?: number;
  total_results?: number;
  start_index?: number;
  page_number?: number;
  items_per_page?: number;
};

export type CompanySearchItem = {
  title?: string;
  company_name?: string;
  company_number?: string;
  company_status?: string;
  company_type?: string;
  date_of_creation?: string;
  date_of_cessation?: string;
  address_snippet?: string;
  address?: CompaniesHouseAddress;
  description?: string;
  links?: {
    self?: string;
  };
};

export type CompanySearchResponse = {
  items?: CompanySearchItem[];
  total_results?: number;
  start_index?: number;
  items_per_page?: number;
  kind?: string;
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
  date_of_birth?: {
    month?: number;
    year?: number;
  };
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
  start_index?: number;
  items_per_page?: number;
};

export type PscItem = {
  name?: string;
  kind?: string;
  natures_of_control?: string[];
  notified_on?: string;
  ceased_on?: string;
  country_of_residence?: string;
  nationality?: string;
  date_of_birth?: {
    month?: number;
    year?: number;
  };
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
  start_index?: number;
  items_per_page?: number;
};

export type ChargeSecuredDetail = {
  type?: string;
  description?: string;
};

export type ChargeParticulars = {
  type?: string;
  description?: string;
  contains_floating_charge?: boolean;
  contains_fixed_charge?: boolean;
  floating_charge_covers_all?: boolean;
  contains_negative_pledge?: boolean;
  chargor_acting_as_bare_trustee?: boolean;
};

export type ChargeItem = {
  id?: string;
  charge_code?: string;
  charge_number?: number;
  classification?: {
    description?: string;
    type?: string;
  };
  status?: string;
  created_on?: string;
  delivered_on?: string;
  acquired_on?: string;
  satisfied_on?: string;
  resolved_on?: string;
  amount_secured?: string;
  secured_details?: ChargeSecuredDetail | ChargeSecuredDetail[];
  particulars?: ChargeParticulars | ChargeParticulars[];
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
  links?: {
    self?: string;
  };
};

export type ChargesResponse = {
  items?: ChargeItem[];
  total_results?: number;
  total_count?: number;
  unfiltered_count?: number;
  satisfied_count?: number;
  part_satisfied_count?: number;
};

export type OfficerAppointmentItem = {
  name?: string;
  appointed_on?: string;
  resigned_on?: string;
  officer_role?: string;
  occupation?: string;
  nationality?: string;
  country_of_residence?: string;
  address?: CompaniesHouseAddress;
  appointed_to?: {
    company_number?: string;
    company_name?: string;
    company_status?: string;
  };
  links?: {
    company?: string;
  };
  company_number?: string;
  company_name?: string;
  company_status?: string;
};

export type OfficerAppointmentsResponse = {
  name?: string;
  total_results?: number;
  active_count?: number;
  resigned_count?: number;
  inactive_count?: number;
  date_of_birth?: {
    month?: number;
    year?: number;
  };
  items?: OfficerAppointmentItem[];
};

export type OfficerSearchItem = {
  title?: string;
  snippet?: string;
  description?: string;
  appointment_count?: number;
  address?: CompaniesHouseAddress;
  date_of_birth?: {
    month?: number;
    year?: number;
  };
  links?: {
    self?: string;
  };
};

export type OfficerSearchResponse = {
  items?: OfficerSearchItem[];
  total_results?: number;
  start_index?: number;
  items_per_page?: number;
};
