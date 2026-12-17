# Doti — personal edition

A dot themed visual refresh of the original project. Existing features and browser data stay in place. The folder and archive names remain unchanged for compatibility.

# alarm-kimi--main — local setup

This is the original browser application with an **optional, separate** MongoDB notes API. Existing browser data remains in the browser and is not automatically synchronized to MongoDB. The API is not connected to the existing UI and has no authentication; run it only on a trusted local machine, never expose it publicly.

## Run

1. Install Node.js 20+ and optionally start MongoDB locally.
2. In this folder run `npm install`, then copy `.env.example` to `.env` (for example, `cp .env.example .env`).
3. Run `npm start` and visit http://127.0.0.1:3000. Set `PORT` if needed. The browser app is also available directly through `index.html`; external services may require an internet connection.
4. Optional API: `GET /api/health`, `GET /api/notes`, `POST /api/notes` with JSON `{"text":"example"}`. If MongoDB is unavailable the app is served but API requests return 503; restart after starting MongoDB.

## Atlas

In `.env`, replace only `MONGODB_URI` with your Atlas URI **including a database name**. Configure an Atlas database user and network access, and URL-encode special characters in credentials. Never commit `.env`. Do not store sensitive information in this unauthenticated example API.
