import { apiClient } from '../api/client';

export interface IntegrationSyncState {
  integration: string;
  lastSyncedAt: string | null;
  cursor: string | null;
  healthy: boolean;
  lastError: string | null;
  updatedAt: string;
}

export async function listIntegrationSyncStatus(): Promise<IntegrationSyncState[]> {
  const response = await apiClient.request<{ integrations: IntegrationSyncState[] }>(
    '/api/v1/integrations/sync-status'
  );
  return response.integrations;
}

export interface HubspotConnectionStatus {
  connected: boolean;
  accountRef: string | null;
  expiresAt: string | null;
}

export interface HubspotIntegrationStatus {
  connection: HubspotConnectionStatus;
  sync: IntegrationSyncState | null;
}

export async function getHubspotIntegrationStatus(): Promise<HubspotIntegrationStatus> {
  return apiClient.request('/api/v1/integrations/hubspot/status');
}

export async function getHubspotConnectUrl(): Promise<string> {
  const response = await apiClient.request<{ url: string }>(
    '/api/v1/integrations/hubspot/connect-url'
  );
  return response.url;
}

export async function disconnectHubspot(): Promise<void> {
  await apiClient.request('/api/v1/integrations/hubspot/disconnect', { method: 'POST' });
}

export interface GmailConnectionStatus {
  connected: boolean;
  accountRef: string | null;
  expiresAt: string | null;
}

export interface GmailIntegrationStatus {
  connection: GmailConnectionStatus;
  sync: IntegrationSyncState | null;
}

export async function getGmailIntegrationStatus(): Promise<GmailIntegrationStatus> {
  return apiClient.request('/api/v1/integrations/gmail/status');
}

export async function getGmailConnectUrl(): Promise<string> {
  const response = await apiClient.request<{ url: string }>('/api/v1/integrations/gmail/connect-url');
  return response.url;
}

export async function disconnectGmail(): Promise<void> {
  await apiClient.request('/api/v1/integrations/gmail/disconnect', { method: 'POST' });
}

export interface ZohoFormFieldMapping {
  contactName?: string;
  email?: string;
  organizationName?: string;
  eventAssociation?: string;
}

export interface ZohoFormSyncConfig {
  id: string;
  formId: string;
  formName: string;
  enabled: boolean;
  pollIntervalSeconds: number;
  fieldMapping: ZohoFormFieldMapping;
  lastSyncedCursor: string | null;
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ZohoConnectionStatus {
  connected: boolean;
  accountRef: string | null;
  expiresAt: string | null;
}

export interface ZohoIntegrationStatus {
  connection: ZohoConnectionStatus;
  sync: IntegrationSyncState | null;
  forms: ZohoFormSyncConfig[];
}

export async function getZohoIntegrationStatus(): Promise<ZohoIntegrationStatus> {
  return apiClient.request('/api/v1/integrations/zoho/status');
}

export async function getZohoConnectUrl(): Promise<string> {
  const response = await apiClient.request<{ url: string }>(
    '/api/v1/integrations/zoho/connect-url'
  );
  return response.url;
}

export async function disconnectZoho(): Promise<void> {
  await apiClient.request('/api/v1/integrations/zoho/disconnect', { method: 'POST' });
}

export async function listAvailableZohoForms(): Promise<
  Array<{ formId: string; formName: string }>
> {
  const response = await apiClient.request<{
    forms: Array<{ formId: string; formName: string }>;
  }>('/api/v1/integrations/zoho/available-forms');
  return response.forms;
}

export async function upsertZohoFormConfig(input: {
  formId: string;
  formName: string;
  enabled?: boolean;
  pollIntervalSeconds?: number;
  fieldMapping?: ZohoFormFieldMapping;
}): Promise<ZohoFormSyncConfig> {
  const response = await apiClient.request<{ form: ZohoFormSyncConfig }>(
    '/api/v1/integrations/zoho/forms',
    {
      method: 'PUT',
      body: JSON.stringify(input),
    }
  );
  return response.form;
}

export async function deleteZohoFormConfig(formId: string): Promise<void> {
  await apiClient.request(`/api/v1/integrations/zoho/forms/${formId}`, { method: 'DELETE' });
}

export interface WhatsappConnectionStatus {
  connected: boolean;
  phoneNumberId: string | null;
  displayPhoneNumber: string | null;
  businessAccountId: string | null;
}

export interface WhatsappWebhookInfo {
  webhookUrl: string;
  verifyTokenConfigured: boolean;
  limitations: string[];
}

export interface WhatsappIntegrationStatus {
  connection: WhatsappConnectionStatus;
  sync: IntegrationSyncState | null;
  webhook: WhatsappWebhookInfo;
}

export async function getWhatsappIntegrationStatus(): Promise<WhatsappIntegrationStatus> {
  return apiClient.request('/api/v1/integrations/whatsapp/status');
}

export async function connectWhatsapp(input: {
  accessToken: string;
  phoneNumberId: string;
  businessAccountId?: string;
  displayLabel?: string;
}): Promise<{ connected: boolean; phoneNumberId: string; displayPhoneNumber: string | null }> {
  return apiClient.request('/api/v1/integrations/whatsapp/connect', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function disconnectWhatsapp(phoneNumberId: string): Promise<void> {
  await apiClient.request('/api/v1/integrations/whatsapp/disconnect', {
    method: 'POST',
    body: JSON.stringify({ phoneNumberId }),
  });
}

export interface LinkedInConnectionStatus {
  connected: boolean;
  accountRef: string | null;
  expiresAt: string | null;
}

export interface LinkedInRateLimitHealth {
  healthy: boolean;
  recentThrottleCount: number;
  events: Array<{
    id: string;
    endpoint: string;
    eventType: string;
    message: string | null;
    createdAt: string;
  }>;
}

export interface LinkedInIntegrationStatus {
  connection: LinkedInConnectionStatus;
  sync: IntegrationSyncState | null;
  rateLimit: LinkedInRateLimitHealth;
}

export async function getLinkedInIntegrationStatus(): Promise<LinkedInIntegrationStatus> {
  return apiClient.request('/api/v1/integrations/linkedin/status');
}

export async function getLinkedInConnectUrl(): Promise<string> {
  const response = await apiClient.request<{ url: string }>(
    '/api/v1/integrations/linkedin/connect-url'
  );
  return response.url;
}

export async function disconnectLinkedIn(): Promise<void> {
  await apiClient.request('/api/v1/integrations/linkedin/disconnect', { method: 'POST' });
}
