# Goalfy AI Demo

A lightweight demo of a GoalfyAI-like target execution platform.

Core loop:

```text
Goal input -> AI plan -> user confirmation -> visible execution -> key confirmation -> final report -> scenario pack reuse
```

## Run

```bash
npm install
npm run dev
```

- Frontend: http://localhost:5173
- Backend: http://localhost:8787

## MVP Scope

- Project creation from a goal
- Plan generation and editing
- Step-by-step execution visibility
- Confirmation gate before sensitive/tool steps
- Mock tools for search, analysis, and document generation
- Save a completed run as a scenario pack
- Run again from a saved scenario pack
