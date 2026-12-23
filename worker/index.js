// Single Worker entry point for the 3 API routes this site needs
// (functions/ Pages-Functions-style file routing doesn't work with
// Cloudflare's current git-connected "Workers" deployment flow - it only
// supports the classic Pages product, which is no longer offered as a
// distinct creation path in the dashboard). wrangler.jsonc's
// `assets.run_worker_first: ["/api/*"]` sends every /api/* request here;
// everything else is served directly from the static build (dist/) without
// ever invoking this Worker, including the SPA fallback for client-side
// routes (assets.not_found_handling: "single-page-application").
import { handleOf } from './of.js'
import { handleTf } from './tf.js'
import { handleDiscordAuthCallback, handleAuthApi } from './discord-auth.js'
import { handleDbApi } from './dbApi.js'
import { handleUpload, handleScreenshotGet } from './screenshots.js'
import { withSecurityHeaders } from './securityHeaders.js'
import { edgeCached } from './kvSafe.js'
import { handleClanMembers } from './clanMembers.js'
import { handleRoster } from './roster.js'
import { handleClanLedger } from './clanLedger.js'
import { handleMemberGames } from './memberGames.js'
import { handleMostImproved, handleEloRows } from './trends.js'
import { handleGameDetail } from './gameDetail.js'
import { handleSoloLatest, handleVerifyOwnership } from './soloLatest.js'
import { handleHotApi } from './hotApi.js'
import { handleUsersApi } from './usersApi.js'
import { refreshRankedBlob, handleFfaMonth } from './ranked.js'
import { handleQueueMe } from './queueMe.js'
import { handleSeen, handleVisitors } from './siteSeen.js'
import { handlePageReport, handlePageStats } from './sitePages.js'
import { handlePoll } from './sitePoll.js'
import { handleLive } from './liveStatus.js'
import { handleRankedActivity } from './rankedActivity.js'
import { isDev, devGate, handleDevLogin, devAutoLogin } from './devSite.js'
import { handleClanDonors } from './clanDonors.js'
import { handleBoosters } from './boosters.js'
import { handleAvatar } from './avatars.js'
import { handleMentions } from './mentionsApi.js'
import { handleCosmetics } from './cosmetics.js'
import { handleSkinVotes } from './skinVotes.js'
import { syncClanDonors } from './donorBot.js'
import { handleOverlay } from './overlay.js'
import { handleProfileMedia } from './profileMedia.js'
import { handleSpeedrunSubmit, handleSpeedrunPending, hasPendingSpeedruns, startVerifyWorkflow } from './speedrun.js'

const GITHUB_REPO = 'ZilkaTV/cynosure'

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url)

    // Dev copy of the site: password first, then a test sign-in; every page (not only /api) goes through this Worker there.
    if (isDev(env)) {
      const stop = await devGate(request, env)
      if (stop) return stop
      if (pathname === '/api/auth/dev-login') return handleDevLogin(request, env)
      if (!pathname.startsWith('/api/')) {
        const auto = devAutoLogin(request, env)
        if (auto) return auto
        const asset = await env.ASSETS.fetch(request)
        const out = new Response(asset.body, asset)
        out.headers.set('X-Robots-Tag', 'noindex, nofollow')
        return out
      }
    }

    if (pathname.startsWith('/api/internal/users/')) return withSecurityHeaders(await handleUsersApi(request, env, pathname))
    if (pathname.startsWith('/api/internal/hot/')) return withSecurityHeaders(await handleHotApi(request, env, pathname))
    if (pathname.startsWith('/api/of/')) return withSecurityHeaders(await handleOf(request, env))
    if (pathname.startsWith('/api/tf/')) return withSecurityHeaders(await handleTf(request, env))
    // Help chat was retired (widget removed); answer 410 so nothing can reach the old AI/DB path.
    if (pathname === '/api/help-chat') {
      return withSecurityHeaders(new Response(JSON.stringify({ error: 'gone' }), { status: 410, headers: { 'Content-Type': 'application/json' } }))
    }
    if (pathname === '/api/auth/session' || pathname === '/api/auth/logout') return withSecurityHeaders(await handleAuthApi(request, env, pathname))
    if (pathname === '/api/upload-screenshot') return withSecurityHeaders(await handleUpload(request, env))
    if (pathname.startsWith('/api/screenshots/')) return withSecurityHeaders(await handleScreenshotGet(request, env, pathname))
    if (pathname === '/api/db' || pathname === '/api/db/rpc') return withSecurityHeaders(await handleDbApi(request, env, pathname))
    if (pathname === '/api/auth/discord/callback') return withSecurityHeaders(await handleDiscordAuthCallback(request, env))
    if (pathname === '/api/ffa-month') return withSecurityHeaders(await edgeCached(request, ctx, 60, () => handleFfaMonth(request, env)))
    if (pathname === '/api/speedrun/submit') return withSecurityHeaders(await handleSpeedrunSubmit(request, env, ctx))
    if (pathname === '/api/speedrun/pending') return withSecurityHeaders(await handleSpeedrunPending(request, env))
    if (pathname === '/api/profile-media') return withSecurityHeaders(await handleProfileMedia(request, env))
    if (pathname === '/api/mentions') return withSecurityHeaders(await handleMentions(request, env))
    if (pathname.startsWith('/api/avatars/')) return withSecurityHeaders(await handleAvatar(request, env, ctx))
    if (pathname === '/api/card-social' || pathname.startsWith('/api/boosters/') || pathname.startsWith('/api/cards/') || pathname.startsWith('/api/referrals/')) return withSecurityHeaders(await handleBoosters(request, env))
    if (pathname === '/api/clan-donors' || pathname.startsWith('/api/clan-donors/')) return withSecurityHeaders(await handleClanDonors(request, env))
    if (pathname === '/api/seen/pages') return withSecurityHeaders(await handlePageReport(request, env))
    if (pathname === '/api/metrics/pages') return withSecurityHeaders(await handlePageStats(request, env))
    if (pathname === '/api/live') return withSecurityHeaders(await handleLive(request, env))
    if (pathname === '/api/poll' ||pathname.startsWith('/api/poll/')) return withSecurityHeaders(await handlePoll(request, env, pathname))
    if (pathname === '/api/seen') return withSecurityHeaders(await handleSeen(request, env))
    if (pathname === '/api/metrics/visitors') return withSecurityHeaders(await handleVisitors(request, env))
    if (pathname === '/api/queue/me') return withSecurityHeaders(await handleQueueMe(request, env))
    if (pathname === '/api/ranked-activity') return withSecurityHeaders(await edgeCached(request, ctx, 600, () => handleRankedActivity(request, env)))
    if (pathname === '/api/roster') return withSecurityHeaders(await edgeCached(request, ctx, 60, () => handleRoster(request, env, ctx)))
    if (pathname === '/api/clan-ledger') return withSecurityHeaders(await edgeCached(request, ctx, 60, () => handleClanLedger(request, env, ctx)))
    if (pathname === '/api/member-games') return withSecurityHeaders(await edgeCached(request, ctx, 600, () => handleMemberGames(request, env)))
    if (pathname === '/api/trends/most-improved') return withSecurityHeaders(await edgeCached(request, ctx, 1800, () => handleMostImproved(request, env)))
    if (pathname === '/api/trends/elo-rows') return withSecurityHeaders(await edgeCached(request, ctx, 600, () => handleEloRows(request, env)))
    if (pathname === '/api/skin-votes') return withSecurityHeaders(await handleSkinVotes(request, env))
    if (pathname === '/api/cosmetics') return withSecurityHeaders(await edgeCached(request, ctx, 3600, () => handleCosmetics(request, env)))
    if (pathname === '/api/clan-members') return withSecurityHeaders(await edgeCached(request, ctx, 3600, () => handleClanMembers(request)))
    if (pathname === '/api/verify-ownership') return withSecurityHeaders(await handleVerifyOwnership(request, env))
    if (pathname === '/api/overlay') return withSecurityHeaders(await edgeCached(request, ctx, 45, () => handleOverlay(request, env)))
    if (pathname === '/api/solo-latest') return withSecurityHeaders(await edgeCached(request, ctx, 15, () => handleSoloLatest(request)))
    if (pathname === '/api/game-detail') return withSecurityHeaders(await edgeCached(request, ctx, 86400, () => handleGameDetail(request, env, ctx)))

    return withSecurityHeaders(
      new Response(JSON.stringify({ error: 'not_found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
  },

  // Fired every 10 minutes by the Cron Trigger declared in wrangler.jsonc -
  // see that file's comment for why this exists (GitHub's own `schedule:`
  // trigger for refresh-details-cron.yml proved unreliable in production).
  // This ONLY pokes GitHub's repository_dispatch API - the actual scan work
  // stays on GitHub Actions, since Workers cap outbound fetch() at
  // 50/invocation on the free tier and that work needs far more than one
  // request. Dispatches four independent workflows off the same tick:
  // refresh-details (stats/roster cache), collect-metrics (the "Metrics"
  // admin dashboard), clan-score-ledger (Win Score/Loss Score/Ratio per
  // game, see src/lib/clanScore.ts), and engine-maintenance (auto-vendor +
  // Max Tiles backfill, added after the same GitHub `schedule:`-only
  // unreliability showed up there too) - each fires its own
  // repository_dispatch so one workflow being slow/failing never blocks
  // the others.
  async scheduled(event, env, ctx) {
    // the CYN bot has its own cron (minute 5 and 35): nothing else runs on that tick
    if (event.cron === '5,35 * * * *') {
      ctx.waitUntil(syncClanDonors(env).catch((err) => console.error('donor bot failed:', err?.message ?? err)))
      return
    }
    // Ticks every 10 minutes and every job runs on every tick. That is affordable now that the big
    // data (member game lists, game details, roster, ledger) lives in Cloudflare D1 instead of
    // Supabase, whose free egress limit is what forced the slower cadence on 2026-10-04.
    // A workflow that is still running is skipped by dispatch() (isWorkflowBusy).
    // D1's free plan allows 5 million rows read per day and the cache jobs read most of them (every 10 minutes they
    // together used ~190k rows an hour). Each runs at its own, slower rhythm and on a different minute; the ranked
    // feed (the live queue) keeps its 10-minute tick.
    const minute = new Date(event.scheduledTime).getUTCMinutes()
    if (minute % 20 === 0) ctx.waitUntil(dispatch(env, 'refresh-details', 'refresh-details-cron.yml'))
    if (minute % 20 === 10) ctx.waitUntil(dispatch(env, 'engine-maintenance', 'engine-maintenance.yml'))
    if (minute % 30 === 10) ctx.waitUntil(dispatch(env, 'clan-score-ledger', 'clan-score-ledger.yml'))
    if (minute % 30 === 20) ctx.waitUntil(dispatch(env, 'collect-metrics', 'collect-metrics.yml'))
    ctx.waitUntil(dispatch(env, 'ranked-feed', 'ranked-feed.yml'))
    // Speedrun submissions wait for the engine check; the submit call already starts it, this tick catches a missed start.
    ctx.waitUntil(hasPendingSpeedruns(env).then((pending) => pending && startVerifyWorkflow(env)))
    // Role sync (wins tiers, speedrun title announcement): every 30 minutes.
    if (new Date(event.scheduledTime).getUTCMinutes() % 30 === 20) ctx.waitUntil(dispatch(env, 'discord-role-sync', 'discord-role-sync.yml'))
    ctx.waitUntil(refreshRankedBlob(env).catch((err) => console.error('ranked refresh failed:', err?.message ?? err)))
  },
}

// GitHub only keeps ONE pending (queued-but-not-started) run per
// repository_dispatch event_type's concurrency group - a newer dispatch
// SILENTLY REPLACES an already-queued one rather than erroring, even with
// `cancel-in-progress: false` in the workflow's own concurrency block
// (that setting only protects a run that has actually STARTED). Confirmed
// against real OpenFrontIO CI tooling: with every workflow here dispatched
// every 5-30 minutes while some (engine-maintenance especially) can run
// 15+ minutes, a dispatch arriving while the previous one is still queued
// - not yet started - used to vanish with no error anywhere, a plausible
// contributor to the "Max Tiles backfill silent for hours" bug chased
// earlier. Checking first and skipping the dispatch entirely when a run is
// already queued or in progress means there is never a second pending run
// to lose - the next tick ten minutes later tries again regardless.
async function isWorkflowBusy(env, workflowFile) {
  const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/actions/workflows/${workflowFile}/runs?per_page=5`, {
    headers: {
      Authorization: `Bearer ${env.GITHUB_PAT}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'cynosure-cron-trigger',
    },
  })
  if (!res.ok) {
    // A Cloudflare/GitHub hiccup on the status check itself must never
    // block the dispatch - worst case under a false "not busy" is the
    // exact pre-existing behavior (GitHub silently drops the extra
    // dispatch), never a missed run that this check could have prevented.
    console.error(`GitHub run-status check (${workflowFile}) failed: ${res.status}`)
    return false
  }
  const { workflow_runs: runs } = await res.json()
  return (runs ?? []).some((run) => run.status !== 'completed')
}

async function dispatch(env, eventType, workflowFile) {
  if (isDev(env)) return // the dev site never starts the real workflows
  if (await isWorkflowBusy(env, workflowFile)) {
    console.log(`Skipping dispatch (${eventType}): ${workflowFile} already queued or running`)
    return
  }
  return fetch(`https://api.github.com/repos/${GITHUB_REPO}/dispatches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.GITHUB_PAT}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'cynosure-cron-trigger',
    },
    body: JSON.stringify({ event_type: eventType }),
  }).then(
    async (res) => {
      if (!res.ok) console.error(`GitHub dispatch (${eventType}) failed: ${res.status} ${await res.text()}`)
    },
    (err) => console.error(`GitHub dispatch (${eventType}) request failed:`, err),
  )
}
