# Gmail Trash Sender (Chrome Extension)

This extension adds a popup that detects the sender of the currently open Gmail message, counts all messages from that sender across your mailbox (`in:anywhere has:nouserlabels`), and moves them to Trash in chunks.

## Setup (Google Cloud)

1) Create a Google Cloud project and enable the Gmail API.
2) Configure the OAuth consent screen (External is fine for testing) and add your Google account as a test user.
3) Create OAuth credentials:
   - Application type: **Chrome App**
   - Set the **Application ID** to your extension ID (from `chrome://extensions` after loading the unpacked extension).
4) Copy the **Client ID** and update it in `manifest.json`.

Required scope:

- `https://www.googleapis.com/auth/gmail.modify`

## Install (Unpacked)

1) Open `chrome://extensions` and enable **Developer mode**.
2) Click **Load unpacked** and select this folder.
3) Open Gmail and open any message.
4) Click the extension action to see the sender, count, and Trash button.

## Notes

- This v1 requires an **open message** (not just a selected row).
- Counting is done before trashing; trashing runs a fresh list internally.
- Batch size is 500 IDs per request to stay below API limits.
