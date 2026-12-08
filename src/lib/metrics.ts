// "Metrics" admin dashboard - visible only to holders of the Discord "inner
// circle" role (1367284321270108280). Every number here is precomputed by
// scripts/collect-metrics.mjs (see that file for how); the client only ever
// reads cheap Supabase rows, same "never compute this live in the browser"
// principle as cyn_roster_cache.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useProfile } from './useProfile'
import { useIsAdmin } from './useSession'

export interface TodayMetrics {
  memberCount: number | null
  presenceCount: number | null
  vcActiveToday: number
  vcHoursToday: number
  publicMessages: number
  privateMessages: number
  discordJoinsToday: number
  clanRegistrationsToday: number
  siteVisitsMembers: number
  siteVisitsAnon: number
}

/** Whether the signed-in visitor currently holds the "inner circle" Discord role. */
export function useIsInnerCircle(): boolean {
  const { profile } = useProfile()
  // admins have full access: everything of the inner circle is open to them too
  const isAdmin = useIsAdmin()
  const [isInnerCircle, setIsInnerCircle] = useState(false)

  useEffect(() => {
    if (!profile || !supabase) {
      setIsInnerCircle(false)
      return
    }
    let alive = true
    supabase
      .from('cyn_inner_circle')
      .select('openfront_id')
      .eq('openfront_id', profile.openfront_id)
      .maybeSingle()
      .then(({ data }) => {
        if (alive) setIsInnerCircle(!!data)
      })
    return () => {
      alive = false
    }
  }, [profile])

  return isInnerCircle || isAdmin
}

function todayUtcDateString() {
  return new Date().toISOString().slice(0, 10)
}

export async function getTodayMetrics(): Promise<TodayMetrics | null> {
  if (!supabase) return null
  const today = todayUtcDateString()
  const todayStart = `${today}T00:00:00.000Z`

  // cyn_metrics_daily/cyn_site_visits are readable only `to authenticated`
  // (see supabase/schema.sql) - a stale-but-refreshable session would
  // otherwise silently read back as the anon role, which RLS just filters
  // to zero rows (no error), showing misleadingly "empty" metrics instead
  // of a clear reason. Same proactive-refresh fix already applied to
  // claimQuest/postChatMessage for the same underlying session bug.
  await supabase.auth.getSession()

  const [{ data: daily }, membersCount, anonCount] = await Promise.all([
    supabase.from('cyn_metrics_daily').select('*').eq('day', today).maybeSingle(),
    supabase.from('cyn_site_visits').select('id', { count: 'exact', head: true }).eq('is_member', true).gte('visited_at', todayStart),
    supabase.from('cyn_site_visits').select('id', { count: 'exact', head: true }).eq('is_member', false).gte('visited_at', todayStart),
  ])

  return {
    memberCount: daily?.member_count ?? null,
    presenceCount: daily?.presence_count ?? null,
    vcActiveToday: (daily?.vc_active_member_ids ?? []).length,
    vcHoursToday: Math.round(((daily?.vc_total_minutes ?? 0) / 60) * 10) / 10,
    publicMessages: daily?.public_messages ?? 0,
    privateMessages: daily?.private_messages ?? 0,
    discordJoinsToday: daily?.discord_joins_today ?? 0,
    clanRegistrationsToday: daily?.clan_registrations_today ?? 0,
    siteVisitsMembers: membersCount.count ?? 0,
    siteVisitsAnon: anonCount.count ?? 0,
  }
}

export interface DailyMetricsRow {
  day: string
  memberCount: number | null
  presenceCount: number | null
  vcActiveCount: number
  vcHours: number
  publicMessages: number
  privateMessages: number
  discordJoinsToday: number
  clanRegistrationsToday: number
}

/** Daily history straight from cyn_metrics_daily - one real row per UTC day, oldest first. */
export async function getMetricsHistory(days = 30): Promise<DailyMetricsRow[]> {
  if (!supabase) return []
  await supabase.auth.getSession()
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const { data, error } = await supabase.from('cyn_metrics_daily').select('*').gte('day', since).order('day', { ascending: true })
  if (error || !data) return []
  return (data as Record<string, unknown>[]).map((row) => ({
    day: row.day as string,
    memberCount: row.member_count as number | null,
    presenceCount: row.presence_count as number | null,
    vcActiveCount: ((row.vc_active_member_ids as string[] | null) ?? []).length,
    vcHours: Math.round(((row.vc_total_minutes as number | null ?? 0) / 60) * 10) / 10,
    publicMessages: (row.public_messages as number | null) ?? 0,
    privateMessages: (row.private_messages as number | null) ?? 0,
    discordJoinsToday: (row.discord_joins_today as number | null) ?? 0,
    clanRegistrationsToday: (row.clan_registrations_today as number | null) ?? 0,
  }))
}

/** Plain CSV (openable directly in Excel) for the "download and make your own charts" request. */
export function metricsHistoryToCsv(rows: DailyMetricsRow[]): string {
  const headers = [
    'day',
    'member_count',
    'presence_count',
    'vc_active_count',
    'vc_hours',
    'public_messages',
    'private_messages',
    'discord_joins',
    'clan_registrations',
  ]
  const lines = [headers.join(',')]
  for (const r of rows) {
    lines.push(
      [
        r.day,
        r.memberCount ?? '',
        r.presenceCount ?? '',
        r.vcActiveCount,
        r.vcHours,
        r.publicMessages,
        r.privateMessages,
        r.discordJoinsToday,
        r.clanRegistrationsToday,
      ].join(','),
    )
  }
  return lines.join('\n')
}

const VISIT_LOGGED_KEY = 'cyn:visitLogged'

/** Logs one page-view for today's site-visit metric, at most once per browser tab session. */
export function logSiteVisit(isMember: boolean, openfrontId?: string) {
  // Which member was here (for the Metrics page): reported on every page load, at most once per 30 minutes per tab.
  if (isMember) {
    try {
      const last = Number(sessionStorage.getItem('cyn:seenAt') ?? 0)
      if (Date.now() - last > 30 * 60_000) {
        sessionStorage.setItem('cyn:seenAt', String(Date.now()))
        void fetch('/api/seen', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ openfront_id: openfrontId ?? null }) }).catch(() => {})
      }
    } catch {
      /* storage blocked - skip */
    }
  }
  if (!supabase) return
  try {
    if (sessionStorage.getItem(VISIT_LOGGED_KEY)) return
    sessionStorage.setItem(VISIT_LOGGED_KEY, '1')
  } catch {
    return
  }
  supabase.from('cyn_site_visits').insert({ is_member: isMember }).then(() => {})
}

export interface SeenMember {
  id: string
  name: string
  first: string | null
  last: string | null
}
export interface Visitors {
  today: SeenMember[]
  yesterday: SeenMember[]
}

/** Members who were on the site today and yesterday (Europe/Berlin days). Inner circle only. */
export async function getVisitors(): Promise<Visitors | null> {
  try {
    const res = await fetch('/api/metrics/visitors', { credentials: 'same-origin' })
    return res.ok ? ((await res.json()) as Visitors) : null
  } catch {
    return null
  }
}

export interface PageUsage {
  path: string
  views: number
  seconds: number
  users: number
  /** Everybody who was on the page, most time first. */
  people: { id: string; name: string; seconds: number }[]
}
export interface PageStats {
  today: PageUsage[]
  week: PageUsage[]
  /** The period before: yesterday for "today", the 7 days before for "week" - for the trend arrows. */
  prev: { today: Record<string, { views: number; seconds: number }>; week: Record<string, { views: number; seconds: number }> }
  open: { id: string; name: string; path: string; at: string }[]
}

/** Most used pages (today / last 7 days) and who has which page open right now. Inner circle only. */
export async function getPageStats(): Promise<PageStats | null> {
  try {
    const res = await fetch('/api/metrics/pages', { credentials: 'same-origin' })
    return res.ok ? ((await res.json()) as PageStats) : null
  } catch {
    return null
  }
}

export interface DiscordStatus {
  inGuild: boolean
  hasCynRole: boolean
}

/**
 * openfront id -> whether the member is on the Discord server and holds the
 * Cynosure role, as last synced by scripts/discord-role-sync.mjs. Empty until
 * that table exists and the first sync ran (callers then don't filter).
 */
export async function getDiscordStatus(): Promise<Record<string, DiscordStatus>> {
  if (!supabase) return {}
  const { data, error } = await supabase.from('cyn_member_discord_status').select('openfront_id, in_guild, has_cyn_role')
  if (error || !data) return {}
  return Object.fromEntries(
    (data as { openfront_id: string; in_guild: boolean; has_cyn_role: boolean }[]).map((r) => [r.openfront_id, { inGuild: r.in_guild, hasCynRole: r.has_cyn_role }]),
  )
}
