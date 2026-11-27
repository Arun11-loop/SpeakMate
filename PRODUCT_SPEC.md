# SpeakMate product specification

## Vision

**Theme:** Inclusive Education  
**Tagline:** From knowledge to expression. From assistance to independence.

SpeakMate is a voice-first AI communication training platform for Indian college students, engineering graduates, placement aspirants, and young professionals. It helps learners express what they know in interviews, technical discussions, presentations, and workplace conversations.

The mission is to build an AI that teaches people how to speak for themselves, rather than another AI that simply speaks to people. The prototype should build confidence and transferable communication skills while keeping the learner's voice and choices central.

## Product principles

- **Practice leads:** learners should spend more time speaking than reading AI output.
- **Assistance fades:** coaching adapts and reduces its support as the learner gains confidence.
- **Evidence before advice:** feedback must point to something observable in the learner's actual attempt and separate observation from recommendation.
- **Inclusive by default:** prioritize Indian English accents, English–Kannada language assistance, accessible controls, and respectful treatment of different speech patterns.
- **Honest capability:** clearly label browser support, permissions, AI availability, and any unavailable measurements. Never present simulated output as live voice or analysis.
- **Useful without credentials:** core development and keyless practice must start without API keys or database access.

## Flagship features

1. **Natural real-time AI voice conversations** — optional, low-friction spoken practice with a conversational AI. The browser should explain when real-time AI is unavailable and keep a keyless practice path.
2. **Growth Loop** — repeatable **Speak → Analyze → Coach → Retry → Compare → Transfer** practice. Learners use evidence from one attempt, try again, compare changes, and apply the skill to a new context.
3. **Adaptive communication difficulty** — adjust scenario complexity, time pressure, hints, and coaching depth; gradually reduce AI assistance as the learner becomes more independent.
4. **Technical-to-human communication** — practice explaining engineering ideas clearly to audiences with different levels of technical knowledge.
5. **Personalized communication skill profiles** — show learner-controlled progress and strengths across communication skills, using only measurements the prototype can substantiate.

## Initial prototype boundaries

- Deliver a demonstrable learning loop with a small set of placement and early-career scenarios.
- Use the Web Speech API for keyless speech practice where the browser supports it; communicate support and permission states accurately and provide an accessible fallback.
- Use Web Audio API measurements only where the implementation can explain what was measured and its limitations.
- Make Gemini Live conversations and Gemini text feedback optional server-side integrations. A missing key must never prevent startup or keyless practice.
- Keep prototype progress in LocalStorage. Do not require an account or remote database.
- Defer commercial-grade analytics, authentication, collaborative features, and comprehensive language coverage.
