# VIBOOK Phase 3 — Setup & Deployment Guide

This document summarizes the environment variables, Firebase rules, and runtime endpoints powering VIBOOK Phase 3.

## 1. Optional Server-Side Secrets (`.env` / AI Studio Secrets)

- `GEMINI_API_KEY`: Enables server-side Gemini AI ranking (`POST /api/ai/recommendations`) in VIBOOK Explore. When omitted, Explore falls back automatically to deterministic ranking based on user interests, saves, likes, and follows.
- `STRIPE_SECRET_KEY`: Enables live Stripe billing readiness (`GET /api/monetization/config`). When omitted, Creator Studio and Creator Support operate honestly in Ledger Preview Mode without processing real bank transfers or cards.
- `TURN_SERVER_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`: Optional TURN relay configuration returned by `GET /api/calls/ice-config` alongside Google STUN servers for strict NAT WebRTC calling.

## 2. Firebase Rules Deployment

- **Firestore Rules**: `/firestore.rules` has been validated and deployed to the configured Firestore database (`ai-studio-431c3480-86ca-49ed-9fce-92a455a66f14`).
- **Firebase Storage Rules**: Deploy `/storage.rules` via Firebase CLI to protect `voiceMessages/`, `highlights/`, and `verificationDocs/` in live production:
  ```bash
  firebase deploy --only firestore:rules,storage
  ```

## 3. Running & Building

- Development server (Express + Vite middlewares on port `3000`):
  ```bash
  npm run dev
  ```
- Production build & server start:
  ```bash
  npm run build
  npm start
  ```
