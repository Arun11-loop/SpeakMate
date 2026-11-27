# SpeakMate development instructions

## Product and scope

- SpeakMate is a voice-first communication training prototype for Indian college students, engineering graduates, placement aspirants, and young professionals.
- The mission is to teach people to speak for themselves. Keep learners in control of their practice and progress.
- Prioritize Indian English speech, English–Kannada language assistance, accessibility, and feedback grounded in observable evidence.
- Follow `PRODUCT_SPEC.md`, `ARCHITECTURE.md`, and `DEVELOPMENT_PLAN.md` for product and technical decisions.
- Work only on the phase the user has approved. Do not start a later phase without approval.

## Technical constraints

- Use the existing Next.js App Router, React, TypeScript, Tailwind CSS, and npm setup.
- Keep the application runnable without API keys, database credentials, or external services.
- Add dependencies only when a required feature cannot reasonably be implemented with the current stack.
- Use local or system fonts. Do not add mandatory build-time font downloads.
- Keep API secrets on the server. Never put secrets in client components, `NEXT_PUBLIC_*` variables, source control, or logs.
- Do not introduce authentication, a database, or paid services unless the user approves that scope.
- Preserve `.env.example` as a credentials-free template and keep real `.env*` files out of Git.

## Product integrity and accessibility

- Do not claim voice input, AI conversations, coaching, measurements, analytics, or persistence work until the underlying behavior is implemented and verified.
- Show browser capability and permission states honestly. Provide a keyboard-accessible path and a usable fallback when browser speech support is unavailable.
- Treat accent and language variation respectfully. Do not score a learner's identity or claim that one accent is inherently better.
- Base feedback on captured speech or other stated evidence. Distinguish measured observations from suggestions and disclose uncertainty.
- Use semantic HTML, visible focus states, readable contrast, and reduced-motion-aware interactions.

## Code and verification

- Keep UI in `src/app` and organize future feature-specific logic under `src/features`; put shared browser and server adapters under `src/lib` as described in `ARCHITECTURE.md`.
- Keep browser-only APIs out of server components and server-only secrets out of browser bundles.
- Use strict TypeScript and ESLint. Run `npm run lint`, `npm run typecheck`, and `npm run build` when asked to verify changes.
- Do not add or run test suites unless the user asks for tests.
