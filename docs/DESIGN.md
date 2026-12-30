---
name: Waseel Fintech
colors:
  surface: '#f9f9f9'
  surface-dim: '#dadada'
  surface-bright: '#f9f9f9'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f3f3f3'
  surface-container: '#eeeeee'
  surface-container-high: '#e8e8e8'
  surface-container-highest: '#e2e2e2'
  on-surface: '#1a1c1c'
  on-surface-variant: '#5a4137'
  inverse-surface: '#2f3131'
  inverse-on-surface: '#f0f1f1'
  outline: '#8e7165'
  outline-variant: '#e2bfb2'
  surface-tint: '#a43e00'
  primary: '#a43e00'
  on-primary: '#ffffff'
  primary-container: '#ff6b1a'
  on-primary-container: '#591e00'
  inverse-primary: '#ffb596'
  secondary: '#575e70'
  on-secondary: '#ffffff'
  secondary-container: '#d9dff5'
  on-secondary-container: '#5c6274'
  tertiary: '#006493'
  on-tertiary: '#ffffff'
  tertiary-container: '#00a2eb'
  on-tertiary-container: '#003550'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#ffdbcd'
  primary-fixed-dim: '#ffb596'
  on-primary-fixed: '#360f00'
  on-primary-fixed-variant: '#7d2d00'
  secondary-fixed: '#dce2f7'
  secondary-fixed-dim: '#c0c6db'
  on-secondary-fixed: '#141b2b'
  on-secondary-fixed-variant: '#404758'
  tertiary-fixed: '#cae6ff'
  tertiary-fixed-dim: '#8dcdff'
  on-tertiary-fixed: '#001e30'
  on-tertiary-fixed-variant: '#004b70'
  background: '#f9f9f9'
  on-background: '#1a1c1c'
  surface-variant: '#e2e2e2'
typography:
  display-lg:
    fontFamily: Cairo
    fontSize: 36px
    fontWeight: '700'
    lineHeight: 44px
    letterSpacing: -0.02em
  display-lg-mobile:
    fontFamily: Cairo
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 36px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Cairo
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
  headline-md:
    fontFamily: Cairo
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
  headline-sm:
    fontFamily: Cairo
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 26px
  body-lg:
    fontFamily: Cairo
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Cairo
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Cairo
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 18px
  label-lg:
    fontFamily: Cairo
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
  label-md:
    fontFamily: Cairo
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
  label-sm:
    fontFamily: Cairo
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 14px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  margin: 1.25rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style

This design system is built for Waseel (وسيل), a modern Arabic-first fintech platform designed for everyday banking, multi-currency transfers, and personal expense tracking. The target audience consists of digitally fluent, mobile-first users who value speed, clarity, and effortless control over their finances.

The visual language blends **Minimalism** with **Corporate / Modern** precision:
- **Clarity & Trust:** Generous whitespace, crisp near-white surfaces, and high-contrast charcoal typography establish immediate financial credibility.
- **Energetic Focus:** A vibrant orange accent is used with surgical restraint—reserved for primary actions, active navigation states, and key financial highlights—to guide user attention without visual noise.
- **RTL-First Ergonomics:** Every layout, icon pairing, and typographic hierarchy is structured to feel native in right-to-left (RTL) Arabic contexts while maintaining seamless numeric legibility for balances and transactions.

## Colors

The palette is anchored in a crisp, high-contrast light mode that prioritizes legibility for dense financial data.

- **Primary (`#FF6B1A`):** Vibrant bright orange used for primary call-to-action buttons, active tab indicators, progress bar fills, and featured virtual debit/credit cards.
- **Secondary (`#111827`):** Deep charcoal/slate used for primary headings, account balances, and high-emphasis icons. It provides stark, accessible contrast against white surfaces.
- **Neutral (`#FAFAFA` / `#FFFFFF`):** The application canvas sits on `#FAFAFA` to create a subtle distinction from pure white (`#FFFFFF`) elevated cards and containers.
- **Supporting Neutrals & Borders:**
  - **Muted Text (`#6B7280`):** Used for secondary labels, timestamps, currency codes, and inactive navigation icons.
  - **Subtle Borders (`#E5E7EB`):** Hairline 1px borders that define card boundaries, list dividers, and input fields without heavy visual weight.
- **Semantic Accents:** Use `#10B981` (emerald) for positive income/growth indicators and `#EF4444` (red) for expenses or destructive actions, paired with soft tinted backgrounds (`#ECFDF5` and `#FEF2F2`).

## Typography

The design system uses **Cairo** across all typographic roles to ensure cohesive, modern Arabic RTL rendering alongside clean Latin/numeric characters.

- **Numeric Alignment:** Financial figures, account balances, and transaction amounts should use tabular numerals (`font-variant-numeric: tabular-nums`) so columns of numbers align cleanly.
- **RTL Hierarchy:** Headings and primary balances align to the right in RTL layouts, while currency codes and directional indicators (such as chevrons) mirror appropriately.
- **Responsive Scaling:** `display-lg` is reserved for hero account balances on tablet and desktop; on mobile viewports, it scales down to `display-lg-mobile` (28px) to prevent wrapping on narrow screens.

## Layout & Spacing

This design system uses a **fluid grid** that adapts cleanly across mobile, tablet, and desktop viewports while maintaining generous breathing room around financial data.

- **Mobile (< 640px):** 4-column fluid grid with `1rem` (16px) gutters and `1.25rem` (20px) outer canvas margins. Cards stack vertically or scroll horizontally in carousels (e.g., virtual debit/credit cards).
- **Tablet (640px – 1024px):** 8-column fluid grid with `1.25rem` gutters and `1.5rem` margins. Summary cards and transaction lists sit side-by-side in a 2-column split.
- **Desktop (> 1024px):** 12-column fluid grid with `1.5rem` gutters, capped at a `1280px` max-width container centered on the `#FAFAFA` canvas.
- **Spacing Rhythm:** Component internals rely on `space-md` (16px) for card padding and `space-sm` (8px) for tight label-to-value groupings.

## Elevation & Depth

Visual hierarchy is achieved through **low-contrast outlines** paired with **subtle ambient shadows** for interactive or featured elements:

- **Base Canvas (`#FAFAFA`):** The lowest visual plane.
- **Standard Cards (`#FFFFFF`):** Elevated primarily by color contrast against the canvas and a crisp `1px solid #E5E7EB` border, keeping the interface flat, fast, and uncluttered.
- **Featured Surfaces & Floating Actions:** Virtual bank cards, bottom navigation bars, and floating action buttons use a soft, diffused ambient shadow (`0 8px 24px -4px rgba(17, 24, 39, 0.06)`) to lift them off the page without harsh dark borders.

## Shapes

The design system adopts a **Rounded (`2`)** shape language (`0.5rem` / 8px base radius) that feels approachable, modern, and tactile.

- **Standard Controls (`0.5rem` / 8px):** Input fields, secondary buttons, and small status badges.
- **Cards & Containers (`1rem` / 16px):** Account summary cards, transaction list containers, and virtual debit/credit cards use `rounded-lg` for a smooth, friendly silhouette.
- **Pills & Avatars (`9999px`):** Primary CTA buttons, recipient avatars, and floating bottom navigation action buttons use full pill/circular geometry to invite touch interaction.

## Components

- **Buttons:**
  - *Primary:* Solid `#FF6B1A` background, `#FFFFFF` text, `label-lg` typography, pill-shaped (`9999px` radius), `48px` height.
  - *Secondary:* Pure white `#FFFFFF` background, `1px solid #E5E7EB` border, `#111827` text, `0.5rem` radius.
- **Cards:**
  - *Account / Summary Card:* `#FFFFFF` background, `1px solid #E5E7EB` border, `1rem` radius, `space-md` (16px) internal padding.
  - *Virtual Bank Card:* Vibrant `#FF6B1A` gradient or crisp `#FFFFFF` surface with subtle ambient shadow, `1rem` radius, displaying masked card numbers and balance in `headline-lg`.
- **Lists (Transactions & Recipients):**
  - Clean vertical rows separated by `1px solid #F3F4F6` dividers. Each row pairs a `40px` circular icon/avatar container on the start side (right in RTL) with `body-md` title, `body-sm` muted subtitle, and right/end-aligned tabular amount.
- **Input Fields:**
  - `#FFFFFF` background, `1px solid #E5E7EB` border, `0.5rem` radius, `48px` height. Focus state transitions border to `#FF6B1A` with a subtle `3px` outer ring (`rgba(255, 107, 26, 0.15)`).
- **Chips & Quick Actions:**
  - Compact pill or `0.5rem` rounded tiles (`#F9FAFB` background, `#111827` text) for transfer types (e.g., Own Transfer, Currency Transfer) and time filters.
- **Checkboxes & Radio Buttons:**
  - `20px` controls with `1.5px solid #D1D5DB` unselected borders; selected states fill with `#FF6B1A` and a crisp white checkmark/dot.
- **Bottom Navigation Bar:**
  - Fixed `#FFFFFF` bar with a `1px solid #E5E7EB` top border, featuring `#6B7280` inactive icons and a centered, elevated `#FF6B1A` circular action button for primary transfers.