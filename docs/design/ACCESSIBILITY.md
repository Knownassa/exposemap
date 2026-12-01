# Accessibility

The MVP uses the existing Radix/shadcn primitives and semantic HTML rather than bespoke
interactive widgets. The goal is WCAG 2.2 AA behaviour, verified progressively.

## Implemented

- Visible two-pixel focus ring using the primary token, with outline offset.
- Main controls sized for 44 px touch targets; map/list switches expose a pressed state.
- Search input, category select and map controls have accessible names.
- Results and map regions are labelled landmarks.
- Auth, report, correction and account flows use Radix dialogs with focus trapping,
  escape handling and labelled fields.
- Password fields announce type and a minimum length; the sign-up copy explains public
  anonymity.
- Status messages use `role="status"` where appropriate and colour is paired with text.
- Map attribution is preserved for OpenStreetMap/OpenFreeMap.
- `prefers-reduced-motion: reduce` disables animation, transition and smooth scrolling.
- Errors are rendered as readable pages rather than raw JSON.
- The review text keeps a normal reading size and does not rely on zoom-blocking layout.
- Server-side validation is authoritative; field-level messages supplement it.

## Tested

- Auth dialog: dialog role, labelled email/password, password minimum length, pressed
  mode buttons and anonymity copy.
- Report dialog: signed-out state explains sign-in and does not render the form.
- Database and domain tests cover content rules that affect what assistive technology can
  encounter, such as hidden pending reviews and identity-free public review data.

## Still required

- Keyboard-only walkthrough of the map, clustered pins and list selection.
- Screen-reader pass over exploration, place detail, voting and moderation.
- Browser zoom and text-spacing checks at 200%.
- Contrast measurement of every semantic pair in context.
- Reduced-motion verification in a real browser.
- Form error announcement review with a screen reader.

These are tracked in [`../ROADMAP.md`](../ROADMAP.md) and [`../TASKS.md`](../TASKS.md).
