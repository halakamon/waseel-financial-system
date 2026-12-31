export interface SelectOption {
  value: string;
  label: string;
}

export const DOMAIN_LABELS: Record<string, string> = {
  // PartyType
  INDIVIDUAL: 'شخص',
  COMPANY: 'مكتب',
  CUSTOMER: 'عميل',
  CLIENT: 'عميل',
  AGENT: 'وكيل',
  OFFICE: 'مكتب',
  BRANCH: 'فرع',
  EXCHANGE: 'مكتب صرافة',
  PARTNER: 'شريك',
  SUPPLIER: 'مورد',
  MERCHANT: 'تاجر',
  // PaymentMethod
  CASH: 'نقدي',
  BANK: 'تحويل بنكي',
  BANK_TRANSFER: 'تحويل بنكي',
  OFFICE_ACCOUNT: 'حساب المكتب',
  WIRE: 'حوالة بنكية',
  CHECK: 'شيك',
  CHEQUE: 'شيك',
  WALLET: 'محفظة إلكترونية',
  CARD: 'بطاقة',
  OTHER: 'أخرى',
  // RateSource
  API: 'مزامنة تلقائية',
  EXTERNAL: 'مصدر خارجي',
  EXTERNAL_API: 'مزامنة تلقائية',
  MANUAL: 'إدخال يدوي',
  SYSTEM: 'النظام',
};

export const PARTY_TYPE_VALUES = ['INDIVIDUAL', 'COMPANY'] as const;
export const PAYMENT_METHOD_VALUES = ['CASH', 'BANK_TRANSFER', 'OFFICE_ACCOUNT'] as const;
export const RATE_SOURCE_VALUES = ['API', 'MANUAL'] as const;

export function getDomainLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return DOMAIN_LABELS[value] ?? value;
}

export const PARTY_TYPE_OPTIONS: SelectOption[] = PARTY_TYPE_VALUES.map((value) => ({
  value,
  label: getDomainLabel(value),
}));

export const PAYMENT_METHOD_OPTIONS: SelectOption[] = PAYMENT_METHOD_VALUES.map((value) => ({
  value,
  label: getDomainLabel(value),
}));

export const RATE_SOURCE_OPTIONS: SelectOption[] = RATE_SOURCE_VALUES.map((value) => ({
  value,
  label: getDomainLabel(value),
}));