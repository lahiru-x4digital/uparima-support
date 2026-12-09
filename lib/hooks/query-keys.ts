import type { TemplateListParams } from "@/types/template-list";
import type { TicketListParams } from "@/types/ticket";
import type { BulkSmsCustomerParams, SmsHistoryParams } from "@/types/sms";
import type { RatingListParams } from "@/types/rating";
import type { ComplaintListParams } from "@/types/complaint";

export const ticketKeys = {
  all: ["tickets"] as const,
  lists: () => ["tickets", "list"] as const,
  list: (params: TicketListParams) => ["tickets", "list", params] as const,
  detail: (id: string) => ["tickets", "detail", id] as const,
  assignmentHistory: (id: string) => ["tickets", "assignment-history", id] as const,
  count: (name: string) => ["tickets", "count", name] as const,
};

export const deskKeys = {
  me: ["desk", "me"] as const,
  staff: ["desk", "staff"] as const,
  allStaff: ["desk", "staff", "all"] as const,
  routing: ["desk", "routing"] as const,
};

export const botKeys = {
  all: ["bot"] as const,
  texts: (p: object) => ["bot", "texts", p] as const,
  history: (key: string) => ["bot", "texts", "history", key] as const,
  flows: ["bot", "flows"] as const,
  meta: ["bot", "flows", "meta"] as const,
  flow: (flow: string) => ["bot", "flows", flow] as const,
  issues: (flow: string, graph: unknown) => ["bot", "flows", flow, "issues", graph] as const,
};

export const settingsKeys ={ routing: ["settings", "routing"] as const };

export const accountKeys ={ twoFactor: ["account", "two-factor"] as const };

export const rideKeys = { detail: (id: string) => ["ride", id] as const };

export const careTemplateKeys = {
  all: ["care-templates"] as const,
  list: (p: TemplateListParams) => ["care-templates", "list", p] as const,
  detail: (id: number) => ["care-templates", id] as const,
};

export const botChatKeys = {
  all: ["bot-chats"] as const,
  list: (search: string, incompleteDriver?: boolean, toOnboard?: boolean) =>
    ["bot-chats", "list", search, !!incompleteDriver, !!toOnboard] as const,
  thread: (phone: string, sessionId: string | null) =>
    ["bot-chats", "thread", phone, sessionId ?? "legacy"] as const,
};

export const whatsappIncomingKeys = {
  all: ["whatsapp-incoming"] as const,
  list: (filter: object, page: number) => ["whatsapp-incoming", "list", filter, page] as const,
};

export const emailAccountKeys = {
  all: ["email-accounts"] as const,
  providers: ["email-accounts", "providers"] as const,
};

export const mailboxKeys = {
  all: ["mailbox"] as const,
  list: (accountId: number, folder: string, q: string) => ["mailbox", accountId, "list", folder, q] as const,
  message: (accountId: number, id: string) => ["mailbox", accountId, "message", id] as const,
};

export const smsKeys = {
  countries: ["sms", "countries"] as const,
  history: (params: SmsHistoryParams) => ["sms", "history", params] as const,
  bulkCustomers: (params: BulkSmsCustomerParams) => ["sms", "bulk", "customers", params] as const,
  bulkBatches: ["sms", "bulk", "batches"] as const,
};

export const messageTemplateKeys = {
  email: ["email-templates"] as const,
  emailList: (p: TemplateListParams) => ["email-templates", "list", p] as const,
  emailDetail: (id: number) => ["email-templates", id] as const,
  whatsapp: ["whatsapp-templates"] as const,
  whatsappList: (p: TemplateListParams) => ["whatsapp-templates", "list", p] as const,
  whatsappDetail: (id: number) => ["whatsapp-templates", id] as const,
  whatsappMeta: ["whatsapp-templates", "meta-status"] as const,
  audio: ["audio-templates"] as const,
  audioList: (p: TemplateListParams) => ["audio-templates", "list", p] as const,
  audioDetail: (id: number) => ["audio-templates", id] as const,
};

export const driverKeys = {
  all: ["drivers"] as const,
  /** Every driver list (any status / search), for invalidating them together. */
  lists: ["drivers", "list"] as const,
  list: (status: string, search = "") => ["drivers", "list", status, search] as const,
  pending: ["drivers", "pending"] as const,
  detail: (id: string) => ["drivers", "detail", id] as const,
  subscription: (id: string) => ["drivers", "subscription", id] as const,
  devicePermissions: (id: string) => ["drivers", "device-permissions", id] as const,
  termsStatus: (id: string) => ["drivers", "terms-status", id] as const,
  duplicateDocuments: (id: string) => ["drivers", "duplicate-documents", id] as const,
  vehicleTypes: ["drivers", "vehicle-types"] as const,
  provinces: ["drivers", "provinces"] as const,
  provinceDistricts: (province: string) => ["drivers", "province-districts", province] as const,
  areaSearch: (text: string) => ["drivers", "area-search", text] as const,
  districtCities: (province: string, district: string) => ["drivers", "district-cities", province, district] as const,
  vehicleMakes: (typeId: string) => ["drivers", "vehicle-makes", typeId] as const,
  vehicleModels: (typeId: string, makeId: string) => ["drivers", "vehicle-models", typeId, makeId] as const,
};

export const driverFollowupKeys = {
  all: ["driver-followups"] as const,
  list: (driverId: number | string) => ["driver-followups", "driver", String(driverId)] as const,
  mine: ["driver-followups", "mine"] as const,
};

export const ticketCallKeys = {
  all: ["ticket-calls"] as const,
  list: (ticketId: string) => ["ticket-calls", ticketId] as const,
};

export const driverNoteKeys = {
  all: ["driver-notes"] as const,
  list: (driverId: number | string) => ["driver-notes", String(driverId)] as const,
};

export const driverPaymentKeys = {
  all: ["driver-payments"] as const,
  platformFees: ["driver-payments", "platform-fees"] as const,
  platformFeeLedger: (driverId: number, page: number) =>
    ["driver-payments", "platform-fees", "ledger", driverId, page] as const,
  promotionBalances: ["driver-payments", "promotion-balances"] as const,
  withdrawals: (status: string, page: number) => ["driver-payments", "withdrawals", status, page] as const,
  planPayments: (status: string, page: number) => ["driver-payments", "plan-payments", status, page] as const,
  planPaymentsWaiting: ["driver-payments", "plan-payments", "waiting"] as const,
  settings: ["driver-payments", "settings"] as const,
};

export const rideHistoryKeys = {
  list: (p: unknown) => ["rides", "list", p] as const,
  path: (id: string) => ["rides", "path", id] as const,
};

export const ratingKeys = {
  all: ["ratings"] as const,
  list: (params: RatingListParams) => ["ratings", "list", params] as const,
  detail: (id: number | string) => ["ratings", "detail", id] as const,
};

export const complaintKeys = {
  all: ["complaints"] as const,
  list: (params: ComplaintListParams) => ["complaints", "list", params] as const,
};

export const sosKeys = {
  all: ["sos"] as const,
  active: ["sos", "active"] as const,
  list: (status: string, page: number) => ["sos", "list", status, page] as const,
  detail: (id: string) => ["sos", "detail", id] as const,
};

export const performanceKeys = {
  mine: (from: string, to: string) => ["performance", "mine", from, to] as const,
  approvals: (from: string, to: string) => ["performance", "approvals", from, to] as const,
  completed: (from: string, to: string, page: number) => ["performance", "completed", from, to, page] as const,
};
