# LinkedIn Reactions Downloader — Developer Notes

## What this is
A Chrome/Edge extension that downloads all reactions from a LinkedIn post as a CSV file.
Built as 4 files — no build process, no dependencies.

---

## Files
- `manifest.json` — extension config (Manifest V3)
- `popup.html` — the UI shown when you click the toolbar button
- `popup.js` — handles UI, URL parsing, and CSV download
- `content.js` — injected into LinkedIn pages; makes all API calls

---

## How it works

1. User pastes a LinkedIn post URL (or it auto-fills from the active tab)
2. `popup.js` parses the URL to extract the post URN (e.g. `urn:li:activity:1234567890`)
3. `popup.js` opens a port to `content.js` running inside the LinkedIn tab
4. `content.js` makes authenticated calls to LinkedIn's internal Voyager GraphQL API
5. Results are paginated (100 per request), collected, and sent back to the popup
6. `popup.js` builds a CSV and triggers a download

---

## Why content.js makes the API calls (not popup.js)
LinkedIn rejects API calls that don't originate from `linkedin.com`. The extension popup
runs on a chrome-extension:// URL, so its requests were being blocked. The content script
runs inside the LinkedIn tab itself, so requests come from the correct origin.

---

## API details

**Endpoint:**
```
GET https://www.linkedin.com/voyager/api/graphql
  ?variables=(count:100,start:0,threadUrn:urn%3Ali%3Aactivity%3A...)
  &queryId=voyagerSocialDashReactions.<hash>
```

**Auth:** Uses the `JSESSIONID` cookie value as the `csrf-token` request header.

**QueryId:** The `<hash>` changes when LinkedIn deploys new code. `content.js` scans
LinkedIn's loaded JS bundles at runtime to find the current hash, and falls back to a
hardcoded value if not found. If the extension stops working, the queryId is the first
thing to check — find it by opening DevTools on a LinkedIn page, going to Network,
filtering for `voyager/api/graphql`, and copying the `queryId` from a request URL.

**Response structure:**
```
data.data.socialDashReactionsByReactionType.elements[]
  .reactionType        — "LIKE", "PRAISE", "EMPATHY", etc.
  .reactorLockup
    .title.text        — person's full name
    .subtitle.text     — their LinkedIn headline (title + company)
    .label.text        — connection degree ("1st", "2nd", "3rd+")
    .navigationUrl     — link to their profile
```

**Note:** LinkedIn does not return reaction timestamps in this API response.
Reactions are returned in chronological order (oldest first), so the "Reaction #"
column in the CSV represents order (1 = first to react).

---

## CSV columns
| Column | Source |
|---|---|
| Reaction # | Sequential counter (1 = first to react) |
| Name | `reactorLockup.title.text` |
| Degree | `reactorLockup.label.text` |
| Headline | `reactorLockup.subtitle.text` |
| Profile URL | `reactorLockup.navigationUrl` |
| Reaction | `reactionType` mapped to friendly name |

---

## Known limitations
- No reaction timestamps (not available in LinkedIn's API response)
- Profile URLs use LinkedIn's internal ID format, not the vanity URL
- LinkedIn may rate-limit large posts (300ms delay between pages is built in)
- If LinkedIn redeploys their JS, the queryId may need updating

---

## If it stops working
1. Open LinkedIn in Chrome, open DevTools (F12) → Network tab
2. Open any post with reactions and click the reactions count to open the modal
3. Filter network requests for `graphql`
4. Find a request to `voyager/api/graphql` with `voyagerSocialDashReactions` in the URL
5. Copy the full `queryId` value
6. Update `FALLBACK_QUERY_ID` in `content.js` with the new value
