// Self-repair for a blank page after a deploy. A browser that asks for a script while the new version is still rolling out
// gets index.html back instead (the single-page fallback) and, because everything under /assets/ is cached for a year, keeps
// that answer: the app never starts again, also not in an OBS browser source. This fetches the failed files past the cache
// and reloads once they are real again. It is a file of its own (not inline) because the CSP allows scripts from 'self' only.
;(function () {
  var KEY = 'boot-guard'
  var busy = false

  function isAsset(url) {
    return typeof url === 'string' && url.indexOf('/assets/') !== -1
  }

  // True when the file is really there now. cache: 'reload' also replaces the bad copy in the browser.
  function refetch(url) {
    return fetch(url, { cache: 'reload' })
      .then(function (r) {
        return r.ok && (r.headers.get('content-type') || '').indexOf('text/html') === -1
      })
      .catch(function () {
        return false
      })
  }

  function reloadOnce() {
    try {
      // at most once a minute, so a file that stays broken can never make the page reload in a loop
      if (Date.now() - Number(sessionStorage.getItem(KEY) || 0) < 60000) return
      sessionStorage.setItem(KEY, String(Date.now()))
    } catch (e) {
      return
    }
    location.reload()
  }

  function repair(urls, attempt) {
    Promise.all(urls.map(refetch)).then(function (ok) {
      if (ok.every(Boolean)) return reloadOnce()
      // still rolling out (or offline): look again shortly, without reloading into an error page
      if (attempt < 6) setTimeout(function () { repair(urls, attempt + 1) }, 10000)
    })
  }

  function start(extra) {
    if (busy) return
    var urls = [].map
      .call(document.querySelectorAll('script[src], link[href]'), function (el) {
        return el.src || el.href
      })
      .concat(extra || [])
      .filter(isAsset)
    if (!urls.length) return
    busy = true
    repair(urls, 1)
  }

  // the start script, the shared chunk or the stylesheet did not load
  window.addEventListener(
    'error',
    function (e) {
      var el = e.target
      if (el && isAsset(el.src || el.href)) start()
    },
    true,
  )

  // a page that is loaded on demand did not load
  window.addEventListener('vite:preloadError', function (e) {
    var found = /https?:\/\/\S+\/assets\/[\w.-]+/.exec(String(e.payload && e.payload.message))
    start(found ? [found[0]] : [])
  })
})()
