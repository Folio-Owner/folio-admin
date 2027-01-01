import { fmtDate, fmtDateTime, planName } from './format'
import { t } from './i18n'
import type { Code, Device, License, Move, Plan, Shop, Trial } from './types'
import type { Main } from './api'

export type Kind = 'active' | 'trial' | 'suspended' | 'expired' | 'trial_over' | 'moved' | 'none'
export type Tone = 'good' | 'warn' | 'bad' | 'info' | 'mute'
export interface DeviceState {
  device: Device
  shop?: Shop
  license?: License
  trial?: Trial
  /** Paid for, waiting for the customer to type it in. */
  pending: Code[]
  kind: Kind
  tone: Tone
  label: string
  detail: string
  plan: Plan | 'trial' | null
  started: string | null
  /** Null: never ends, or never started. */
  expires: string | null
  /** A subscription in its last 7 days, or a trial in its last 24 hours: the same limits the server uses. */
  soon: boolean
}

const DAY = 86400_000
export const kindLabel = (k: Kind) => ({
  active: t('فعّال', 'Active'), trial: t('تجربة', 'Trial'), suspended: t('موقوف', 'Suspended'), expired: t('اشتراك منتهٍ', 'Expired'),
  trial_over: t('تجربة منتهية', 'Trial over'), moved: t('نُقل ترخيصه', 'Transferred'), none: t('بلا ترخيص', 'No license'),
})[k]
const TONE: Record<Kind, Tone> = { active: 'good', trial: 'info', suspended: 'bad', expired: 'bad', trial_over: 'warn', moved: 'mute', none: 'mute' }

export function deviceStates(d: Pick<Main, 'devices' | 'shops' | 'licenses' | 'trials' | 'codes' | 'moves'>, now = Date.now()): DeviceState[] {
  const shops = new Map(d.shops.map((s) => [s.id, s]))
  const licenses = new Map(d.licenses.map((l) => [l.device_id, l]))
  const trials = new Map(d.trials.map((x) => [x.device_id, x]))
  return d.devices.map((device): DeviceState => {
    const license = licenses.get(device.id)
    const trial = trials.get(device.id)
    const left = (iso: string) => new Date(iso).getTime() - now
    const make = (kind: Kind, detail: string, of: 'license' | 'trial' | null): DeviceState => {
      const expires = of === 'license' ? license!.expires_at : of === 'trial' ? trial!.expires_at : null
      return {
        device, license, trial, kind, detail, expires,
        shop: shops.get(device.shop_id ?? license?.shop_id ?? ''),
        pending: d.codes.filter((c) => c.device_id === device.id && c.status === 'pending'),
        tone: TONE[kind], label: kindLabel(kind),
        plan: of === 'license' ? license!.plan : of === 'trial' ? 'trial' : null,
        started: of === 'license' ? license!.starts_at : of === 'trial' ? trial!.started_at : null,
        soon: expires != null && ((kind === 'active' && left(expires) <= 7 * DAY) || (kind === 'trial' && left(expires) <= DAY)),
      }
    }
    if (license?.status === 'suspended') return make('suspended', planName(license.plan), 'license')
    if (license && (!license.expires_at || left(license.expires_at) > 0))
      return make('active', license.expires_at ? t(`${planName(license.plan)}، حتى ${fmtDate(license.expires_at)}`, `${planName(license.plan)}, until ${fmtDate(license.expires_at)}`) : t('دائم، بلا تاريخ انتهاء', 'Lifetime, never ends'), 'license')
    // A running trial still works after a subscription lapses, as in the server's `check`.
    if (trial && left(trial.expires_at) > 0) return make('trial', t(`حتى ${fmtDateTime(trial.expires_at)}`, `Until ${fmtDateTime(trial.expires_at)}`), 'trial')
    if (license) return make('expired', t(`انتهى ${fmtDate(license.expires_at)}`, `Ended ${fmtDate(license.expires_at)}`), 'license')
    if (d.moves.some((m) => m.from_device === device.id)) return make('moved', t('الترخيص على جهاز آخر', 'The license is on another device'), null)
    if (trial) return make('trial_over', t(`انتهت ${fmtDate(trial.expires_at)}`, `Ended ${fmtDate(trial.expires_at)}`), 'trial')
    return make('none', t('لم يبدأ تجربة ولا اشتراكاً', 'No trial or subscription yet'), null)
  })
}

/** How long since the program last reached the server. Says nothing about being online now: the server does not know that. */
export function contact(x: DeviceState, now = Date.now()): { quiet: boolean; text: string } {
  const last = x.device.last_seen
  if (!last) return { quiet: false, text: t('لم يتصل بعد', 'Never connected') }
  // A lifetime license works without internet, so silence is normal there.
  const quiet = now - new Date(last).getTime() > 7 * DAY && x.license?.plan !== 'permanent'
  return { quiet, text: '' }
}

export const FREE_MOVES = 2
export const freeMovesUsed = (moves: Move[], licenseId: string, now = Date.now()) =>
  moves.filter((m) => m.free && m.license_id === licenseId && new Date(m.at).getTime() > now - 365 * DAY).length
