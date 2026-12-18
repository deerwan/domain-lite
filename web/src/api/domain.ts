import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/http";
import type {
  DnsAccountItem,
  DnsRecord,
  DiscoveredDomain,
  EnrichResult,
  NotifySettings,
  RecordLog,
  RecordPreview,
  StatsResult,
  Zone
} from "@/types/api";

export function listDnsAccounts() {
  return apiGet<DnsAccountItem[]>("/api/dns-accounts");
}

export function createDnsAccount(data: {
  type: string;
  name: string;
  access_key: string;
  secret_key: string;
  ext?: string;
}) {
  return apiPost<null>("/api/dns-accounts", data);
}

export function deleteDnsAccount(id: number) {
  return apiDelete<null>(`/api/dns-accounts/${id}`);
}

export function listZones(accountId: number) {
  return apiGet<Zone[]>(`/api/dns-accounts/${accountId}/zones`);
}

export function listRecords(accountId: number, zone: string) {
  return apiGet<DnsRecord[]>(
    `/api/dns-accounts/${accountId}/zones/${encodeURIComponent(zone)}/records`
  );
}

export function previewRecord(
  accountId: number,
  zone: string,
  data: {
    action: "create" | "update" | "delete";
    record_id?: string;
    record?: Partial<DnsRecord>;
  }
) {
  return apiPost<RecordPreview>(
    `/api/dns-accounts/${accountId}/zones/${encodeURIComponent(zone)}/records/preview`,
    data,
    { timeout: 60000 }
  );
}

export function createRecord(
  accountId: number,
  zone: string,
  data: Partial<DnsRecord>
) {
  return apiPost<null>(
    `/api/dns-accounts/${accountId}/zones/${encodeURIComponent(zone)}/records`,
    data
  );
}

export function updateRecord(
  accountId: number,
  zone: string,
  recordId: string,
  data: Partial<DnsRecord>
) {
  return apiPut<null>(
    `/api/dns-accounts/${accountId}/zones/${encodeURIComponent(
      zone
    )}/records/${encodeURIComponent(recordId)}`,
    data
  );
}

export function deleteRecord(accountId: number, zone: string, recordId: string) {
  return apiDelete<null>(
    `/api/dns-accounts/${accountId}/zones/${encodeURIComponent(
      zone
    )}/records/${encodeURIComponent(recordId)}`
  );
}

export function listDiscoveredDomains(refresh = false) {
  return apiGet<DiscoveredDomain[]>(
    `/api/domains/discovered${refresh ? "?refresh=1" : ""}`
  );
}

export function enrichWhois() {
  return apiPost<EnrichResult>("/api/domains/enrich-whois", {}, { timeout: 120000 });
}

export function checkSsl() {
  return apiPost<EnrichResult>("/api/domains/check-ssl", {}, { timeout: 120000 });
}

export function setDomainWhois(data: {
  domain: string;
  dns_account_id: number;
  registrar?: string;
  expire_at?: string | null;
  status?: string;
}) {
  return apiPut<null>("/api/domains/whois", data);
}

export function clearDomainWhois(data: {
  domain: string;
  dns_account_id: number;
}) {
  return apiDelete<null>("/api/domains/whois", data);
}

export function getNotifySettings() {
  return apiGet<NotifySettings>("/api/notify-settings");
}

export interface EmailNotifyConfig {
  email_host?: string;
  email_port?: number;
  email_username?: string;
  email_password?: string;
  email_from?: string;
  email_tls?: string;
}

export function updateNotifySettings(
  data: {
    enabled: boolean;
    type: string;
    webhook_url?: string;
    chat_id: string;
    threshold_days: number;
    sync_interval_min: number;
  } & EmailNotifyConfig
) {
  return apiPut<null>("/api/notify-settings", data);
}

export function testNotifySettings(
  data: {
    type: string;
    webhook_url?: string;
    chat_id: string;
    threshold_days: number;
  } & EmailNotifyConfig
) {
  return apiPost<null>("/api/notify-settings/test", data);
}

export function getStats(refresh = false) {
  return apiGet<StatsResult>(`/api/stats${refresh ? "?refresh=1" : ""}`);
}

export function listRecordLogs(params?: { account?: number | string; zone?: string }) {
  return apiGet<RecordLog[]>("/api/record-logs", params);
}
