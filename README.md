# howgoodiknowjcole

A fan-made J. Cole trivia game with Solo, local Duel/Party, and online room modes.

## Stack
- React + TypeScript + Vite
- Custom responsive CSS + Framer Motion + Lucide
- Node.js + Express + Socket.IO for online rooms
- Curated, editable trivia bank (`client/src/questions.ts`)
- Apple iTunes Search API for catalog lookup; MusicBrainz is a documented future metadata fallback

## Run locally
Requires Node.js 20+.

```bash
npm install
npm run dev
```

- Frontend: http://localhost:5173
- Online room server: http://localhost:3001/health

To run production frontend build:
```bash
npm run build
npm start
```

## Modes
- **Solo:** 10 randomized questions, points and a final fan tier.
- **Duel / Party (same screen):** each player answers the same question in turn before the round advances; shared scoreboard.
- **Online room:** host creates a five-character room code; guests join; host starts a synchronized room; each player answers once per question; the answer is revealed after everyone submits; host advances the round. Up to 12 players.

## Music data and rights
The quiz works without Spotify. The optional catalog lookup uses Apple's public iTunes Search API:
`/api/music/search?term=J%20Cole` (server-side proxy with a five-minute in-memory cache)

Apple's promotional-content terms restrict use of preview clips and artwork. This implementation displays catalog search results with store links and attribution language; it deliberately does **not** embed previews as entertainment or download/cache audio. Review Apple's current terms before using artwork or samples in a public deployment. MusicBrainz is another option for recording/release metadata; provide a meaningful User-Agent and respect its one-request-per-second limit.

## Accuracy and content
The question bank is manually curated and intentionally editable. Review facts and answer explanations before public launch. This is an unofficial fan project and is not affiliated with J. Cole, Dreamville, Spotify, Apple, or MusicBrainz.

## Deploy
- Deploy `client` as a Vite static site (Vercel/Netlify).
- Deploy `server` as a Node service (Render/Fly.io).
- Set `VITE_SERVER_URL` in the client build environment to the deployed server origin.
- Configure CORS to the deployed frontend origin before public launch.
- Add persistence (Redis/Postgres) and reconnect handling before expecting large public traffic.
