---
name: Waseel
colors:
  surface: '#101412'
  surface-dim: '#101412'
  surface-bright: '#363a38'
  surface-container-lowest: '#0b0f0d'
  surface-container-low: '#181c1a'
  surface-container: '#1c201e'
  surface-container-high: '#272b29'
  surface-container-highest: '#323633'
  on-surface: '#e0e3df'
  on-surface-variant: '#bccac1'
  inverse-surface: '#e0e3df'
  inverse-on-surface: '#2d312f'
  outline: '#86948b'
  outline-variant: '#3d4a43'
  surface-tint: '#5edcab'
  primary: '#5edcab'
  on-primary: '#003826'
  primary-container: '#34b98a'
  on-primary-container: '#00432f'
  inverse-primary: '#006c4d'
  secondary: '#bdc9c2'
  on-secondary: '#28332e'
  secondary-container: '#434e48'
  on-secondary-container: '#b2bfb7'
  tertiary: '#ffb3af'
  on-tertiary: '#621014'
  tertiary-container: '#f8827e'
  on-tertiary-container: '#701b1d'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#7df9c6'
  primary-fixed-dim: '#5edcab'
  on-primary-fixed: '#002115'
  on-primary-fixed-variant: '#005139'
  secondary-fixed: '#d9e5de'
  secondary-fixed-dim: '#bdc9c2'
  on-secondary-fixed: '#131e19'
  on-secondary-fixed-variant: '#3e4944'
  tertiary-fixed: '#ffdad7'
  tertiary-fixed-dim: '#ffb3af'
  on-tertiary-fixed: '#410005'
  on-tertiary-fixed-variant: '#802728'
  background: '#101412'
  on-background: '#e0e3df'
  surface-variant: '#323633'
typography:
  amount-lg:
    fontFamily: IBM Plex Sans Arabic
    fontSize: 28px
    fontWeight: '600'
    lineHeight: 36px
  amount-md:
    fontFamily: IBM Plex Sans Arabic
    fontSize: 22px
    fontWeight: '600'
    lineHeight: 28px
  title-lg:
    fontFamily: IBM Plex Sans Arabic
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
  title-md:
    fontFamily: IBM Plex Sans Arabic
    fontSize: 17px
    fontWeight: '600'
    lineHeight: 24px
  title-sm:
    fontFamily: IBM Plex Sans Arabic
    fontSize: 15px
    fontWeight: '600'
    lineHeight: 22px
  body-md:
    fontFamily: IBM Plex Sans Arabic
    fontSize: 15px
    fontWeight: '400'
    lineHeight: 22px
  body-sm:
    fontFamily: IBM Plex Sans Arabic
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
  label-md:
    fontFamily: IBM Plex Sans Arabic
    fontSize: 13px
    fontWeight: '500'
    lineHeight: 18px
  caption:
    fontFamily: IBM Plex Sans Arabic
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 0.75rem
  margin: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 0.75rem
  space-lg: 1rem
  space-xl: 1.5rem
---

## Brand & Style

This design system supports Waseel, an Arabic-first (RTL) mobile money transfer and ledger application. The brand personality is calm, disciplined, and transparent—built to inspire immediate trust when users review balances, record ledger entries, or authorize transfers.

The visual language combines **Dark-Mode Minimalism** with **Low-Contrast Outlines**:
- **Flat & Uncluttered:** Zero drop shadows and zero gradients keep the interface focused on financial data.
- **Crisp Structural Boundaries:** `1px` solid borders and dividers separate surfaces without visual noise.
- **RTL-Native:** All layouts, reading flows, and directional icons are mirrored for Arabic right-to-left ergonomics.
- **Restrained Accent:** The primary emerald green is reserved strictly for the main action button and the active navigation tab, preventing visual fatigue.

## Colors

The palette is anchored in deep forest-charcoal neutrals to reduce eye strain in dark environments while maintaining high legibility for financial figures.

### Surface & Neutral Roles
- **Background (`#0E1210`):** Base canvas for all screens.
- **Surface (`#161C19`):** Elevated containers, input fields, and bottom navigation bars.
- **Card (`#1C2320`):** Ledger cards, summary panels, and grouped content.
- **Border (`#33403A`):** `1px` structural outlines around cards, inputs, and buttons.
- **Divider (`#27302C`):** `1px` horizontal separators between ledger rows and list items.

### Accent & Interactive Roles
- **Primary (`#34B98A`):** Used exclusively for the primary call-to-action button and the active tab indicator.
- **Primary Tint (`#16352A`):** Subtle tinted background for active states, selected chips, or positive highlights.
- **Secondary (`#2A3530`):** Background for secondary buttons and neutral interactive pills.

### Text & Semantic Roles
- **Primary Text (`#F2F4F3`):** Headlines, amounts, and primary ledger descriptions.
- **Secondary Text (`#9DAAA3`):** Captions, timestamps, and supporting metadata.
- **Success (`#8FD14F`):** Completed transfers and positive ledger balances.
- **Warning (`#E9B44C`):** Pending verifications or approaching limits.
- **Error (`#F07178`):** Failed transfers, overdue entries, and validation errors.
- **Info (`#7DA7F0`):** Informational notices and neutral system updates.

## Typography

**IBM Plex Sans Arabic** is used across all typographic roles to ensure crisp Arabic glyph rendering and seamless alignment with Latin numerals.

- **Tabular Numerals:** All monetary amounts (`amount-lg` at `28px` semibold and `amount-md` at `22px` semibold) must use `tabular-nums` so columns of figures align vertically in ledger lists.
- **Hierarchy:** Screen titles use `20px` semibold (`title-lg`), standard body copy uses `15px` regular (`body-md`), and metadata/timestamps use `12px` regular (`caption`).
- **RTL Alignment:** Text is right-aligned by default (`dir="rtl"`), with currency symbols and units following standard Arabic financial formatting.

## Layout & Spacing

The mobile layout uses a **4-column fluid grid** with `16px` (`1rem`) outer screen margins and `12px` (`0.75rem`) column gutters.

### Spacing Scale
All component padding and element gaps strictly follow the `4 / 8 / 12 / 16 / 24` px rhythm:
- `space-xs` (`4px`): Tight icon-to-label gaps or inline badge padding.
- `space-sm` (`8px`): Compact vertical spacing between related text lines.
- `space-md` (`12px`): Default gap between form elements and grid gutters.
- `space-lg` (`16px`): Standard screen padding and internal card padding.
- `space-xl` (`24px`): Section-to-section vertical separation.

### RTL & Adaptation
Use CSS logical properties (`padding-inline`, `margin-inline-start`) so spacing mirrors automatically in RTL. On larger mobile viewports or tablets, maintain the `16px` screen margin and cap content width at `600px` centered to preserve ledger readability.

## Elevation & Depth

This design system is strictly **flat**:
- **No Shadows:** Drop shadows, ambient blurs, and elevation shadows are prohibited.
- **No Gradients:** All surfaces, buttons, and cards use solid, flat fills.
- **Tonal & Border Hierarchy:** Depth is established by stepping from Background (`#0E1210`) to Surface (`#161C19`) to Card (`#1C2320`), reinforced by `1px` solid borders (`#33403A`) and `1px` dividers (`#27302C`).

## Shapes

A controlled, rounded-rectangle language softens the technical precision of the ledger:
- **Cards & Containers:** `16px` (`1rem`) corner radius.
- **Buttons, Inputs & Chips:** `12px` (`0.75rem`) corner radius.
- **Circular Elements:** Avatars and status dots use full `9999px` pill/circle rounding.

## Components

All icons across components must use a consistent **outline** stroke style.

- **Buttons:**
  - *Primary Button:* Reserved for the single main action per screen. Solid `#34B98A` fill, `#0E1210` semibold text, `12px` radius, `16px` horizontal padding.
  - *Secondary Button:* `#2A3530` fill, `#F2F4F3` text, `1px` `#33403A` border, `12px` radius.
- **Cards:** `#1C2320` background, `1px` `#33403A` border, `16px` radius, `16px` internal padding.
- **Input Fields:** `#161C19` surface, `1px` `#33403A` border, `12px` radius, `15px` text (`#F2F4F3`), `#9DAAA3` placeholder. Focus state transitions border to `#34B98A`.
- **Lists (Ledger Rows):** Transparent background separated by `1px` `#27302C` dividers. Right-aligned title and caption; left-aligned tabular-nums amount (`#8FD14F` for credits, `#F2F4F3` or `#F07178` for debits).
- **Chips:** `12px` radius, `1px` `#33403A` border. Selected state uses `#16352A` (primary tint) background with `#34B98A` text.
- **Checkboxes & Radio Buttons:** `1px` `#33403A` outline on `#161C19` surface. Checked state uses `#34B98A` border and fill.
- **Bottom Navigation:** `#161C19` surface with a `1px` `#27302C` top border. Outline icons; active tab uses `#34B98A`, inactive tabs use `#9DAAA3`.