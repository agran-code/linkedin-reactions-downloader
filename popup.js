// popup.js — handles UI and delegates API calls to the content script

'use strict';

document.addEventListener('DOMContentLoaded', () => {
  const urlInput   = document.getElementById('url-input');
  const downloadBtn = document.getElementById('download-btn');
  const statusEl   = document.getElementById('status');
  const errorEl    = document.getElementById('error');

  // Auto-fill URL if current tab is a LinkedIn post
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    if (tab?.url?.match(/linkedin\.com\/(posts|feed\/update)\//)) {
      urlInput.value = tab.url;
    }
  });

  downloadBtn.addEventListener('click', async () => {
    clearMessages();
    const url = urlInput.value.trim();

    if (!url) {
      showError('Please paste a LinkedIn post URL.');
      return;
    }

    const urn = extractPostUrn(url);
    if (!urn) {
      showError(
        'Could not read the post from that URL.\n' +
        'Supported formats:\n' +
        '  linkedin.com/posts/name_slug-12345-ABCD/\n' +
        '  linkedin.com/feed/update/urn:li:activity:12345/'
      );
      return;
    }

    downloadBtn.disabled = true;
    showStatus('Connecting to LinkedIn…');

    try {
      // Ensure we have an active LinkedIn tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.url?.includes('linkedin.com')) {
        showError('Please navigate to LinkedIn in your browser before using this extension.');
        return;
      }

      showStatus('Fetching reactions…');

      const reactions = await fetchViaContentScript(tab.id, urn, (count) => {
        showStatus(`Fetching reactions… ${count} so far`);
      });

      if (reactions.length === 0) {
        showStatus('No reactions found on this post.');
        return;
      }

      showStatus(`Saving ${reactions.length} reactions to CSV…`);
      downloadCSV(reactions, url);
      showStatus(`✓ Done! ${reactions.length} reactions saved to your Downloads folder.`);

    } catch (err) {
      showError(err.message);
      console.error('[LinkedIn Reactions]', err);
    } finally {
      downloadBtn.disabled = false;
    }
  });

  // ─── Helpers ───────────────────────────────────────────────────────────────

  function showStatus(msg) { statusEl.textContent = msg; errorEl.textContent = ''; }
  function showError(msg)  { errorEl.textContent  = msg; statusEl.textContent = ''; }
  function clearMessages() { statusEl.textContent = ''; errorEl.textContent = ''; }
});

// ─── Content script communication ────────────────────────────────────────────

function fetchViaContentScript(tabId, urn, onProgress) {
  return new Promise((resolve, reject) => {
    let port;
    try {
      port = chrome.tabs.connect(tabId, { name: 'reactions-fetch' });
    } catch (e) {
      reject(new Error('Could not connect to LinkedIn tab. Try refreshing the page.'));
      return;
    }

    port.onMessage.addListener((msg) => {
      if (msg.type === 'PROGRESS') {
        onProgress(msg.count);
      } else if (msg.type === 'DONE') {
        port.disconnect();
        resolve(msg.reactions);
      } else if (msg.type === 'ERROR') {
        port.disconnect();
        reject(new Error(msg.error));
      }
    });

    port.onDisconnect.addListener(() => {
      // If the port closes unexpectedly before DONE/ERROR
      if (chrome.runtime.lastError) {
        reject(new Error('Connection to LinkedIn tab was lost. Try refreshing the page.'));
      }
    });

    port.postMessage({ type: 'FETCH_REACTIONS', urn });
  });
}

// ─── URL → Post URN ──────────────────────────────────────────────────────────

function extractPostUrn(rawUrl) {
  let url;
  try { url = decodeURIComponent(rawUrl); } catch { url = rawUrl; }

  // /feed/update/ with explicit URN
  let m = url.match(/\/feed\/update\/(urn:li:[\w]+:\d+)/i);
  if (m) return m[1];

  // /posts/ slug — activity ID is the long number before the reaction-type suffix
  m = url.match(/_(\d{15,})-[A-Z0-9]+\/?(?:[?#]|$)/i);
  if (m) return `urn:li:activity:${m[1]}`;

  // Fallback: any 15+ digit number
  m = url.match(/[^:\d](\d{15,})/);
  if (m) return `urn:li:activity:${m[1]}`;

  return null;
}

// ─── CSV download ─────────────────────────────────────────────────────────────

function downloadCSV(reactions, sourceUrl) {
  const headers = ['Reaction #', 'Name', 'Degree', 'Headline', 'Profile URL', 'Reaction'];
  const rows = reactions.map(r => [
    csvEscape(r.reactionNumber),
    csvEscape(r.name),
    csvEscape(r.degree),
    csvEscape(r.headline),
    csvEscape(r.profileUrl),
    csvEscape(r.reactionType),
  ]);

  const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);

  const timestamp = new Date().toISOString().substring(0, 10);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = `linkedin-reactions-${timestamp}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(blobUrl);
}

function csvEscape(value) {
  return `"${String(value || '').replace(/"/g, '""')}"`;
}
