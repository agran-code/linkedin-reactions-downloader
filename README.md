# LinkedIn Reactions Downloader

A Chrome extension that downloads everyone who reacted to a LinkedIn post, sorted chronologically, as a CSV file.

Works for **personal posts** and **company page posts**.

---

## Installation (one-time setup)

1. Open Chrome and go to: **chrome://extensions**
2. In the top-right corner, turn on **Developer mode**
3. Click **Load unpacked**
4. Select the `linkedin-reactions` folder (the folder containing this README)
5. The extension will appear in your toolbar — click the puzzle piece icon 🧩 and pin it

---

## How to use it

1. Make sure you are **logged in to LinkedIn** in Chrome
2. Navigate to any LinkedIn post you want to export — or just copy the post URL
3. Click the extension icon in your Chrome toolbar
4. Paste the post URL (or it may auto-fill if you're on the post page)
5. Click **Download CSV**
6. The file saves to your **Downloads** folder

---

## CSV columns

| Column | Description |
|---|---|
| Name | Person's full name |
| Profile URL | Link to their LinkedIn profile |
| Reaction | Like, Celebrate, Love, Insightful, Support, Funny |
| Reacted At (UTC) | Date and time they reacted |

Results are sorted **oldest to newest**.

---

## Supported URL formats

- `https://www.linkedin.com/posts/username_some-slug-123456789-LIKE/`
- `https://www.linkedin.com/feed/update/urn:li:activity:123456789/`
- `https://www.linkedin.com/feed/update/urn:li:ugcPost:123456789/`

---

## Troubleshooting

**"Not logged in to LinkedIn"** — Log in to linkedin.com in Chrome, then try again.

**"Post not found"** — Check the URL is correct and the post is still live.

**"Access denied"** — You may not have permission to view reactions (e.g. a post you don't own or a restricted company page).

**"Rate limit reached"** — LinkedIn has temporarily throttled requests. Wait 1–2 minutes and try again.

**Empty CSV / 0 reactions** — The post may genuinely have no reactions, or LinkedIn may have changed their internal API. Check the browser console (F12 → Console) for details.

---

## Notes

- This extension uses LinkedIn's **internal API** — the same one their website uses. It is not an official LinkedIn API.
- LinkedIn's Terms of Service technically prohibit automated data collection. This tool is intended for **personal use** to export your own post data.
- No data is sent anywhere — everything runs locally in your browser.
