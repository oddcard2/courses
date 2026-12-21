# CV Interview Prep: feedback

Write your comments here: anything about a lesson, a widget, a question or the course as a whole. Add a new entry at the bottom with the next number. Agents never change your text; they only fill in the Status and Resolution lines (see `/AGENTS.md` → "Tracking file formats").

Template:
```
## F-001 · YYYY-MM-DD · your name · lesson id (or "course")
What you noticed or want changed.
Status: new
Resolution:
```

## Entries

## F-002 · 2026-12-21 · you · m11-l03
Recorded from chat by Claude. You relayed another agent's review of PR #133: "I checked the Barlow Twins calculator in CV lesson 11.3's open PR. The jump from 0.009 to 3.49 comes from shrinking the shared signal while keeping the second view's noise fixed. When I scaled the noise down too, the term stayed at 0.009." It proposed renaming the preset "Weak shared signal, fixed view noise" and fixing the quiz answer: "uniformly shrinking nonconstant embeddings leaves ideal correlation unchanged; exactly constant embeddings have zero variance, so correlation is undefined." You wrote: "Check if it's true and fix if it is".
Status: done (PR #133)
Resolution: confirmed by running the calculator's own code (scale and noise shrunk together: Cᵢᵢ 0.95, term 0.009; noise 0, scale 3 to 0.01: Cᵢᵢ 0.996, term 0.000). Preset renamed; the example, the SIGReg paragraph, the "What to notice" note and quiz question `btscale` corrected; a paragraph on exactly constant embeddings added (official code: `BatchNorm1d(affine=False)`, so a constant dimension gives Cᵢᵢ = 0). Calculator code unchanged.
