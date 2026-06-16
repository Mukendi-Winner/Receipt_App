export type InvoiceStatus = 'brouillon' | 'envoyee' | 'payee' | 'retard' | 'annulee';
export type InvoiceFormat = 'simple' | 'grille';

export type Company = {
  id: string;
  ownerName: string;
  name: string;
  address: string;
  sector: string;
  rccm: string;
  taxNumber: string;
  phone: string;
  email: string;
  exchangeRate: number;
  invoicePrefix: string;
  logoDataUri?: string;
  stampDataUri?: string;
  createdAt: string;
};

export type Client = {
  name: string;
  companyName: string;
  address: string;
  phone: string;
  email: string;
  taxNumber: string;
};

export type InvoiceItem = {
  id: string;
  description: string;
  unit: string;
  quantity: number;
  unitPriceCdf: number;
};

export type Invoice = {
  id: string;
  companyId: string;
  number: string;
  client: Client;
  items: InvoiceItem[];
  status: InvoiceStatus;
  format: InvoiceFormat;
  exchangeRate: number;
  issuedAt: string;
  dueAt: string;
  notes: string;
};

export type AppData = {
  companies: Company[];
  invoices: Invoice[];
  activeCompanyId?: string;
};

export const emptyClient: Client = {
  name: '',
  companyName: '',
  address: '',
  phone: '',
  email: '',
  taxNumber: '',
};

export const defaultCompany: Omit<Company, 'id' | 'createdAt'> = {
  ownerName: '',
  name: '',
  address: '',
  sector: '',
  rccm: '',
  taxNumber: '',
  phone: '',
  email: '',
  exchangeRate: 2850,
  invoicePrefix: 'FAC',
};

export function createId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

export function createEmptyItem(): InvoiceItem {
  return {
    id: createId('item'),
    description: '',
    unit: 'pcs',
    quantity: 1,
    unitPriceCdf: 0,
  };
}

export function invoiceTotalCdf(items: InvoiceItem[]) {
  return items.reduce((sum, item) => sum + item.quantity * item.unitPriceCdf, 0);
}

export function invoiceTotalUsd(items: InvoiceItem[], exchangeRate: number) {
  return exchangeRate > 0 ? invoiceTotalCdf(items) / exchangeRate : 0;
}

export function formatCdf(value: number) {
  return `${new Intl.NumberFormat('fr-CD', { maximumFractionDigits: 0 }).format(value)} CDF`;
}

export function formatUsd(value: number) {
  return `${new Intl.NumberFormat('fr-CD', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(value)} USD`;
}

export function nextInvoiceNumber(company: Company, invoices: Invoice[]) {
  const year = new Date().getFullYear();
  const prefix = company.invoicePrefix || 'FAC';
  const count = invoices.filter((invoice) => invoice.companyId === company.id).length + 1;
  return `${prefix}-${year}-${String(count).padStart(4, '0')}`;
}

export function defaultDueDate() {
  const date = new Date();
  date.setDate(date.getDate() + 15);
  return date.toISOString().slice(0, 10);
}

export function statusLabel(status: InvoiceStatus) {
  const labels: Record<InvoiceStatus, string> = {
    brouillon: 'Brouillon',
    envoyee: 'Envoyee',
    payee: 'Payee',
    retard: 'En retard',
    annulee: 'Annulee',
  };
  return labels[status];
}
