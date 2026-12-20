# G.PLAN

A drag-and-drop builder for GP Chronic Condition Management Plans (GPCCMP). Coloured blocks for
conditions, goals, actions and care team members snap into a flush four-column board, Scratch-style.

This is the **phase 1 clickable prototype**. Everything runs in the browser and is saved to the
browser's local storage. **All patients, providers and numbers are made-up examples.**

## Try it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
```

## What's in the prototype

- **Home menu**: New Plan, Review Plan, Library, Address book, plus patient search, plans due for
  review and drafts not yet finalised.
- **Plan board**: four columns (Condition with subtypes and comments, Goals, Actions, Who). Cells
  are flat and flush, text sits at the top, and condition and goal cells stretch to span
  everything attached to them.
- **Snapping rules**: a piece only fits its own column's sockets. Sockets glow while you drag, a
  piece within about 36 px of a valid socket snaps in, and a wrong drop springs back with a hint.
  Dragging a goal or action takes everything to its right with it.
- **Palette** on the left with Conditions, Subtypes, Goals, Actions and Who tabs and search. Click
  an empty socket and the palette jumps to the right tab, filtered to that condition; click a
  block (or press Enter in the search) to place it. Drag a piece onto the palette to delete it,
  with undo.
- **Medical history panel**: active conditions are solid chips, inactive ones (resolved, in
  remission, not actively managed) are dashed. Drag an inactive chip onto the board to reactivate
  it; drag a condition row up to the panel to make it inactive. Its goals and actions are kept and
  come back when it is reactivated.
- **Edit in place**: double-click any piece. Changed wording can be saved as a new library option,
  either to your own favourites or shared with the practice.
- **Details panel** for target values, due dates, the patient's own words, frequency and owner.
- **Address book** shared across the practice, shown as "name · specialty", with list and card
  views and CSV import.
- **Roles**: switch between GP and nurse at the top. A nurse drafts and marks the plan "Ready for
  GP"; only a GP can finalise and sign.
- **Finalise checklist** (empty sockets, review date, consent, allied health cap, MyMedicare).
- **Patient view**: larger text, plain-language headings, the patient's own words, no codes or
  provider numbers.
- **Outputs**: plan PDF and patient copy PDF (optionally password-protected with the patient's
  date of birth), "Email to patient" via the practice's own email program, copy as text for the
  clinical notes, and a FHIR R4 Bundle export.
- **Reviews** create a new plan version linked to the previous one, with each goal marked
  achieved, ongoing or changed.

## Data model

`src/types.ts` mirrors HL7 FHIR R4 / AU Core: Patient, Condition (with clinicalStatus active,
resolved, remission, inactive), CarePlan, Goal, CarePlan.activity / ServiceRequest, Practitioner,
PractitionerRole and Consent. `src/fhir.ts` builds the export Bundle.

## Stack

React, TypeScript, Vite, dnd-kit, Zustand + Immer, jsPDF.
