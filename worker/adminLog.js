// The admin log: who changed, created or deleted what. Shown to admins on /admin-log (read through the data API, rule in worker/dbApi.js).
// Nobody can write to the table from the browser: only this module (Worker code) inserts rows. A failing log write never stops the action itself.
//
//   logAdmin(env, user, { action, area, target, details })
//     action  'create' | 'change' | 'delete' | 'grant' | 'reject' | 'other'
//     area    short key of the part of the site (e.g. 'chat', 'reports', 'boosters')
//     target  one readable line ("Message of Max: hello ...")
//     details optional object, stored as JSON (the old values of a deleted/changed row, the new values, ...)

const MAX_DETAIL_CHARS = 4000
const KEEP_DAYS = 400

/** Strings are cut, and whatever could be a secret or a private link is never stored. */
function clean(value, depth = 0) {
  if (value == null || typeof value === 'number' || typeof value === 'boolean') return value
  if (typeof value === 'string') return value.length > 300 ? `${value.slice(0, 300)}…` : value
  if (depth > 3) return '…'
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => clean(v, depth + 1))
  if (typeof value === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(value)) {
      if (/token|secret|password|cookie|^user_id$|^discord_user_id$/i.test(k)) continue
      out[k] = clean(v, depth + 1)
    }
    return out
  }
  return String(value).slice(0, 100)
}

export async function logAdmin(env, user, entry) {
  try {
    if (!env?.DB || !user?.id) return
    const member = await env.DB.prepare('SELECT openfront_id, in_game_name FROM cyn_members WHERE user_id = ? OR discord_user_id = ? LIMIT 1').bind(user.id, user.id).first()
    let details = null
    if (entry.details != null) {
      details = JSON.stringify(clean(entry.details))
      if (details.length > MAX_DETAIL_CHARS) details = JSON.stringify({ note: 'too long', start: details.slice(0, MAX_DETAIL_CHARS - 40) })
    }
    await env.DB.prepare('INSERT INTO cyn_admin_log (at, actor_user_id, actor_openfront_id, actor_name, action, area, target, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(new Date().toISOString(), user.id, member?.openfront_id ?? null, member?.in_game_name ?? user.username ?? null, entry.action ?? 'other', String(entry.area ?? '').slice(0, 40), String(entry.target ?? '').slice(0, 300), details)
      .run()
    // now and then the old rows go (a year and a bit is enough to look back)
    if (Math.random() < 0.02) await env.DB.prepare('DELETE FROM cyn_admin_log WHERE at < ?').bind(new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString()).run()
  } catch (err) {
    console.error('admin log write failed:', err?.message ?? err)
  }
}
