// content.js — runs inside the LinkedIn page context
// Handles all API calls so they originate from linkedin.com (avoids CORS/origin issues)

'use strict';

// Guard against re-injection
if (!window.__linkedinReactionsLoaded) {
  window.__linkedinReactionsLoaded = true;

  // ─── Port-based messaging (supports progress updates) ──────────────────────
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== 'reactions-fetch') return;

    port.onMessage.addListener(async (msg) => {
      if (msg.type !== 'FETCH_REACTIONS') return;

      try {
        const reactions = await fetchAllReactions(msg.urn, (count) => {
          try { port.postMessage({ type: 'PROGRESS', count }); } catch { /* port closed */ }
        });
        port.postMessage({ type: 'DONE', reactions });
      } catch (err) {
        port.postMessage({ type: 'ERROR', error: err.message });
      }
    });
  });
}

// ─── CSRF token ───────────────────────────────────────────────────────────────

function getCSRFToken() {
  const m = document.cookie.match(/JSESSIONID=(?:"([^"]+)"|([^;]+))/);
  return m ? (m[1] || m[2]) : null;
}

// ─── QueryId discovery ────────────────────────────────────────────────────────

const FALLBACK_QUERY_ID = 'voyagerSocialDashReactions.41ebf31a9f4c4a84e35a49d5abc9010b';
let _cachedQueryId = null;

async function findQueryId() {
  if (_cachedQueryId) return _cachedQueryId;

  const pattern = /voyagerSocialDashReactions\.([\da-f]{32})/;

  // 1. Inline scripts (fastest)
  for (const script of document.querySelectorAll('script:not([src])')) {
    const m = script.textContent.match(pattern);
    if (m) { _cachedQueryId = `voyagerSocialDashReactions.${m[1]}`; return _cachedQueryId; }
  }

  // 2. Loaded external JS bundles (cache-first, limited to 20)
  const srcUrls = Array.from(document.querySelectorAll('script[src]'))
    .map(s => s.src)
    .filter(src => /licdn\.com|linkedin\.com/.test(src))
    .slice(0, 20);

  for (const src of srcUrls) {
    try {
      const res = await fetch(src, { cache: 'force-cache' });
      if (!res.ok) continue;
      const text = await res.text();
      const m = text.match(pattern);
      if (m) { _cachedQueryId = `voyagerSocialDashReactions.${m[1]}`; return _cachedQueryId; }
    } catch { /* skip */ }
  }

  console.warn('[LinkedIn Reactions] Could not find queryId dynamically, using fallback.');
  _cachedQueryId = FALLBACK_QUERY_ID;
  return _cachedQueryId;
}

// ─── Fetch reactions ──────────────────────────────────────────────────────────

async function fetchAllReactions(urn, onProgress) {
  const csrfToken = getCSRFToken();
  if (!csrfToken) {
    throw new Error('You are not logged in to LinkedIn. Please log in and try again.');
  }

  const queryId = await findQueryId();
  console.log('[LinkedIn Reactions] queryId:', queryId);

  const reactions = [];
  let start = 0;
  const count = 100;

  while (true) {
    const encodedUrn = encodeURIComponent(urn);
    const variables = `(count:${count},start:${start},threadUrn:${encodedUrn})`;
    const apiUrl = `https://www.linkedin.com/voyager/api/graphql?variables=${variables}&queryId=${queryId}`;

    const response = await fetch(apiUrl, {
      credentials: 'include',
      headers: {
        'csrf-token':                csrfToken,
        'x-restli-protocol-version': '2.0.0',
        'x-li-lang':                 'en_US',
        'accept':                    'application/json',
      },
    });

    if (response.status === 401) throw new Error('LinkedIn says you are not logged in. Please log in and try again.');
    if (response.status === 403) throw new Error('Access denied. You may not have permission to see reactions on this post.');
    if (response.status === 429) throw new Error('LinkedIn rate limit reached. Please wait a minute and try again.');
    if (response.status === 404) throw new Error('Post not found. Double-check the URL.');

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`LinkedIn API error (${response.status}): ${body.substring(0, 300)}`);
    }

    const data = await response.json();
    const elements = extractElements(data);

    if (elements.length === 0) break;

    for (const el of elements) {
      const r = parseReactionElement(el);
      if (r) reactions.push(r);
    }

    onProgress(reactions.length);
    start += elements.length;
    if (elements.length < count) break;

    await new Promise(res => setTimeout(res, 300));
  }

  // API returns reactions oldest-first — number them sequentially
  reactions.forEach((r, i) => { r.reactionNumber = i + 1; });
  return reactions;
}

// ─── Response parsing ─────────────────────────────────────────────────────────

function extractElements(data) {
  const inner = data?.data || {};
  for (const key of Object.keys(inner)) {
    const val = inner[key];
    if (Array.isArray(val?.elements)) return val.elements;
    if (Array.isArray(val)) return val;
  }
  return data?.elements || [];
}

function parseReactionElement(el) {
  if (!el) return null;

  const lockup = el.reactorLockup;

  return {
    name:        lockup?.title?.text    || 'Unknown',
    profileUrl:  lockup?.navigationUrl  || '',
    degree:      lockup?.label?.text    || '',   // "1st", "2nd", "3rd+"
    headline:    lockup?.subtitle?.text || '',   // their LinkedIn headline (title + company)
    reactionType: friendlyReaction(el.reactionType || ''),
  };
}

function friendlyReaction(raw) {
  const map = {
    LIKE: 'Like', PRAISE: 'Celebrate', APPRECIATION: 'Support',
    EMPATHY: 'Love', INTEREST: 'Insightful', ENTERTAINMENT: 'Funny',
    CELEBRATE: 'Celebrate', SUPPORT: 'Support', LOVE: 'Love',
    INSIGHTFUL: 'Insightful', FUNNY: 'Funny', CURIOUS: 'Curious',
  };
  return map[raw] || raw || '';
}
