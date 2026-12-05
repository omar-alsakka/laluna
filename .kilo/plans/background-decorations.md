# Plan: Add Decorative Emoji Background Pattern

## Goal
Add decorative background with milky/cream-colored ornamental emoji patterns scattered across the page background, matching the coffee-shop aesthetic.

## Current State
- Background defined in `laluna-coffe/src/styles.scss` on `body` (lines 22-32)
- Uses warm gradient: #fff8ea -> #f4dfc0 -> #d8a96b
- No decorative patterns exist currently

## Changes Required

### 1. File: `laluna-coffe/src/styles.scss` (lines 22-32)

**Step A**: Add `position: relative;` to the existing `body` rule.

**Step B**: Add a new `body::before` pseudo-element rule right after `body {}`:

```scss
body::before {
  content:
    '\2615' '  ' '\1F34B' '    ' '\1F9C1' '      ' '\1F370' '   ' '\2615' '     '
    '\1F34B' '    ' '\1F9C1' '  ' '\2615' '      ' '\1F370' '   ' '\1F34B' '    '
    '\2615' '      ' '\1F9C1' '    ' '\1F370' '  ' '\1F34B' '      ' '\2615' '   '
    '\1F9C1' '    ' '\1F370' '      ' '\2615' '  ' '\1F34B' '    ' '\1F9C1' '   '
    '\1F370' '      ' '\2615' '    ' '\1F34B' '  ' '\1F9C1' '      ' '\1F370' '   '
    '\2615' '  ' '\1F34B' '    ' '\1F9C1' '      ' '\1F370' '   ' '\2615' '     '
    '\1F34B' '    ' '\1F9C1' '  ' '\2615' '      ' '\1F370' '   ' '\1F34B' '    '
    '\2615' '      ' '\1F9C1' '    ' '\1F370' '  ' '\1F34B' '      ' '\2615' '   '
    '\1F9C1' '    ' '\1F370' '      ' '\2615' '  ' '\1F34B' '    ' '\1F9C1' '   '
    '\1F370' '      ' '\2615' '    ' '\1F34B' '  ' '\1F9C1' '      ' '\1F370' '   ';
  position: fixed;
  inset: 0;
  z-index: 0;
  display: flex;
  flex-wrap: wrap;
  align-content: flex-start;
  gap: 2.5rem 1.8rem;
  padding: 2rem;
  font-size: 1.6rem;
  line-height: 3.2;
  letter-spacing: 1.8rem;
  word-spacing: 1.2rem;
  pointer-events: none;
  overflow: hidden;
  filter: grayscale(0.6);
  opacity: 0.55;
}
```

**Emojis used**:
- \2615 = Hot Beverage (coffee)
- \1F34B = Lemon
- \1F9C1 = Cupcake
- \1F370 = Shortcake

### 2. File: `laluna-coffe/src/app/components/home/home.scss` (conditional)

If the emoji layer appears above page content, add to `.best-sellers` and `.categories`:

```scss
position: relative;
z-index: 1;
```

The hero section already has `isolation: isolate` so it should be unaffected.

No HTML changes are needed.

## Expected Result
- Subtle emoji decorations scattered across the entire page background
- Milky/cream appearance via opacity: 0.55 and filter: grayscale(0.6)
- Non-intrusive (pointer-events: none)
- Fixed positioning keeps the pattern always visible
- Matches the warm coffee-shop aesthetic of the existing design
