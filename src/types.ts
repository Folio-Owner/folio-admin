export type Plan = 'month' | 'half_year' | 'permanent'
export type Currency = 'USD' | 'IQD'
export type ReleaseStatus = 'draft' | 'pilot' | 'public' | 'stopped'

export interface Shop { id: string; name: string; contact_name: string | null; phone: string | null; city: string | null; notes: string | null; next_visit: string | null; created_at: string }
export interface Device { id: string; shop_id: string | null; label: string | null; app_version: string | null; first_seen: string | null; last_seen: string | null; last_verified: string | null }
export interface Trial { device_id: string; started_at: string; expires_at: string }
export interface TrialExtension { id: string | number; device_id: string; old_expires: string; new_expires: string; reason: string; at: string }
export interface License { id: string; shop_id: string; device_id: string | null; plan: Plan; status: 'active' | 'suspended'; starts_at: string; expires_at: string | null; max_major: number; created_at: string }
export interface Payment { id: string; shop_id: string | null; license_id: string | null; plan: Plan; amount: number; currency: Currency; method: string | null; receipt_ref: string | null; note: string | null; paid_at: string; voided_at: string | null; void_reason: string | null; created_at: string }
/** Money given back. The payment itself stays in the records; the refund counts on the day it was paid out. */
export interface Refund { id: string; payment_id: string; amount: number; method: string | null; reason: string; at: string }
export interface Code { code: string; device_id: string; shop_id: string | null; plan: Plan; payment_id: string | null; status: 'pending' | 'used' | 'void'; created_at: string; used_at: string | null; license_id: string | null }
export interface Move { id: string | number; license_id: string; from_device: string; to_device: string; free: boolean; reason: string | null; at: string }
export interface Release { id: string; version: string; url: string; signature: string; notes_ar: string | null; notes_en: string | null; status: ReleaseStatus; created_at: string; published_at: string | null }
export interface ReleasePilot { release_id: string; device_id: string }
export interface AuditRow { id: string | number; at: string; by_user: string | null; action: string; details: Record<string, unknown> | null }

export interface Tables {
  shops: Shop; devices: Device; trials: Trial; trial_extensions: TrialExtension; licenses: License; payments: Payment; refunds: Refund
  codes: Code; moves: Move; releases: Release; release_pilots: ReleasePilot; audit_log: AuditRow
}
