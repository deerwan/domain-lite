export interface ApiResult<T> {
  code: number;
  message: string;
  data: T;
  errors?: Array<{ account?: string; error?: string }>;
}

export interface AuthUser {
  id: number;
  username: string;
  role: string;
}

export interface LoginData {
  token: string;
  user: AuthUser;
}

export interface DnsAccountItem {
  id: number;
  type: string;
  name: string;
  access_key: string;
  created_at: string;
}

export interface DiscoveredDomain {
  domain: string;
  zone_id: string;
  account_id: number;
  account_name: string;
  account_type: string;
  registrar?: string;
  expire_at?: string;
  status?: string;
  whois_manual?: boolean;
  privacy?: boolean;
  sync_status?: string;
  sync_error?: string;
  last_check?: string;
  ssl_expire_at?: string;
  ssl_issuer?: string;
  ssl_subject?: string;
  ssl_checked_at?: string;
  ssl_error?: string;
}

export interface EnrichResult {
  total: number;
  success: number;
  failed: number;
  failedList: string[];
}

export interface Zone {
  id: string;
  name: string;
}

export interface DnsRecord {
  id: string;
  name: string;
  type: string;
  content: string;
  ttl: number;
  priority?: number;
  proxied?: boolean;
}

export interface RecordChange {
  field: string;
  before?: string | number | boolean | null;
  after?: string | number | boolean | null;
}

export interface RecordPreview {
  action: string;
  before?: DnsRecord | null;
  after?: DnsRecord | null;
  changes: RecordChange[];
  warnings: string[];
}

export interface NotifySettings {
  enabled: boolean;
  type: string;
  chat_id: string;
  threshold_days: number;
  sync_interval_min: number;
  has_webhook: boolean;
  webhook_masked: string;
  email_host: string;
  email_port: number;
  email_username: string;
  email_from: string;
  email_tls: string;
  has_email_password: boolean;
}

export interface ExpiringItem {
  domain: string;
  expire_at: string;
  days_left: number;
  registrar: string;
  status: string;
  account_name: string;
}

export interface StatsResult {
  total_domains: number;
  expiring_soon: number;
  expired: number;
  ssl_expiring_soon: number;
  ssl_expired: number;
  accounts: number;
  threshold_days: number;
  by_account: Array<{ account_id: number; account_name: string; count: number }>;
  expiring_list: ExpiringItem[];
}

export interface RecordLog {
  id: number;
  account_name: string;
  zone: string;
  action: "create" | "update" | "delete";
  record_type: string;
  record_name: string;
  content_before: string;
  content_after: string;
  created_at: string;
}
