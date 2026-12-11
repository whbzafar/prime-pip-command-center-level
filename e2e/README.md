# Real-browser tests (Playwright, no mocks)

These drive the **actual built app** in a real Chrome and talk to the real Express server.

Pinned: `playwright-core` (see package.json, installed 1.65.2). The browser is the system Chrome/Chromium (`E2E_CHROME`, default `/usr/bin/google-chrome`);
the production image already installs `chromium`, so no extra browser download is needed.

## Run

```bash
npm run build                     # same bundle production serves
PORT=3199 NODE_ENV=production \
  PRIMEPIPFX_BOOTSTRAP_ADMIN_USERNAME=e2e-admin \
  PRIMEPIPFX_BOOTSTRAP_ADMIN_PASSWORD='<a throwaway test password>' node dist/server.cjs &
E2E_PASS='<same password>' npm run e2e:studios
```

Use a **scratch data directory** (copy the repo, delete `data/users.json`), never the live one. Only the app's own host is reachable during the run;
third-party hosts are aborted so results are deterministic. Traces (`*.trace.zip`, open with `npx playwright show-trace`), screenshots and `report.json` go to `e2e/out/`.

## What `agent-studios.e2e.mjs` covers
Auth (unauthenticated refusal), Course Studio (consent gating, ingest, concept list, draft skill, quiz, grading, SSRF refusal shown to the user, persistence after reload, re-open, delete),
Teaching Studio (consent gating, real screen capture via Chrome's fake display source, pause/resume, stop and analyse, honest no-model notice, server persistence, delete), both at desktop and 390 px mobile widths, plus no uncaught page errors, no 5xx from the studios' endpoints and no horizontal overflow.

Not covered: real microphone speech recognition (needs a human voice and Google's recogniser) and visual regression.
