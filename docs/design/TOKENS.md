# Tokens

Tokens are defined once in `src/styles.css` and exposed to Tailwind through `@theme
inline`. Components use semantic roles such as `background`, `foreground`, `primary`,
`muted-foreground`, `border` and `destructive`; they do not hardcode page-specific
colours.

## Colour

| Role | OKLCH | Intent |
| --- | --- | --- |
| Canvas `--background` | `oklch(0.974 0.005 106)` | Warm off-white page field |
| Ink `--foreground` | `oklch(0.264 0.013 151)` | Primary text and map ink |
| Panel `--card` | `oklch(1 0 0)` | White surfaces and dialogs |
| Primary `--primary` | `oklch(0.469 0.086 166)` | Forest green actions, links, focus |
| Secondary `--secondary` | `oklch(0.949 0.006 125)` | Quiet fills and inactive controls |
| Accent `--accent` | `oklch(0.944 0.024 164)` | Selected or highlighted surface |
| Muted text `--muted-foreground` | `oklch(0.49 0.015 150)` | Secondary information |
| Border `--border` | `oklch(0.905 0.011 130)` | Dividers and input outlines |
| Destructive `--destructive` | `oklch(0.544 0.147 33)` | Negative status only |
| Overlay `--overlay` | `oklch(0.264 0.013 151 / 0.4)` | Map and dialog scrim |

The original brief described #F7F7F3, #202722, #FFFFFF, #176B52, #B54735 and #DDE2DB.
The OKLCH roles are the implemented equivalents and must remain the source of truth.

## Type

- Family: system UI sans with `"Noto Sans Bengali"` fallback.
- Body: 14 px default; review text stays readable at normal zoom.
- Result names: approximately 17 px.
- Section headings: 20–26 px.
- Place heading: 30–36 px on larger screens.
- No display font, letter-spacing tricks or all-caps labels for decoration.

## Spacing and shape

- 4/8 px spacing rhythm.
- Controls and panels: 8 px radius; larger surfaces: 12 px maximum.
- Main controls: 44 px minimum touch target.
- Restrained shadow (`--shadow-panel`) only for map overlays and floating panels.
- Borders are quiet and consistent; avoid nested card borders and heavy elevation.

## Motion

- Motion is functional: dialog entry, panel transition and map selection feedback.
- `prefers-reduced-motion: reduce` disables animation, transitions and smooth scrolling.
- No looping decorative animation, parallax or auto-playing carousel.
