# Application appearance

The landing page's visual identity is shared across administration, restaurant workspaces, customer pages, account pages, registration, and sign-in. The admin overview places the registration and growth charts above the summary cards, following the supplied dashboard reference's visual hierarchy.

Shared tokens live in `src/app/theme.css`: royal purple `#4A0086`, deep purple `#2A0053`, yellow `#F4B400`, and lavender `#EFDEFF`. Pale lavender surfaces, purple borders, and muted purple text complete the palette. Existing route styles use these tokens; shared dashboard rules control rounded cards, purple navigation, highlighted active links, chart colors, form controls, and responsive spacing.

The root layout loads the same self-hosted Plus Jakarta Sans and Noto Sans Arabic fonts used by the landing page. Shared entry and navigation components use `public/lyora-logo.png`. The landing page retains its scoped composition and animations.

Arabic workspaces mirror the layout with their existing direction settings. On small screens, sidebars become horizontal navigation and dashboard columns collapse. Focus outlines use the yellow accent. Success, warning, and error indicators retain meaningful status colors. Customer loyalty cards retain restaurant-specific configured colors and logos.

Existing data, filters, exports, permissions, registration steps, and loyalty operations retain their implementations. Saved restaurant branding is applied with store-scoped theme variables; public store metadata includes its two saved colors so customer sign-in can use the same appearance.

Restaurant dashboard charts use vertical bars for today's loyalty units and a doughnut for employee status. Four summary cards retain customer totals, customers served today, reward redemption count, and the top customer. Chart labels and legends provide exact values; empty data renders neutral shapes with explanatory text. Summary cards do not include decorative yellow lines.

Employee management uses a two-column creation/roster composition on wide screens. Permission tiles describe each access level and indicate selected values. Team rows show an initial avatar, contact details, a status badge, and expandable editing controls. On mobile, all sections stack vertically.

Customer management pairs a directory with a compact registration card. Customer avatars, balance pills, and explicit detail links establish the row hierarchy. Below 800px, table rows become customer cards with visible field labels. Search, QR scanning, pagination, and registration retain their existing behavior.

The restaurant topbar uses a rounded panel with workspace context, the active section, a language switch, and restaurant identity. Controls wrap below the section title on mobile; logical spacing supports both writing directions.

The topbar grid icon is a sidebar toggle with an accessible name, expanded state, and controlled sidebar ID. The sidebar starts open. Closing it removes it from layout and keyboard navigation while preserving page state; desktop content expands to fill the space.

Settings groups restaurant details, colors, and loyalty rules into separate cards. Color swatches and editable hex values update an illustrative dashboard/customer-card preview immediately; Save changes persists the settings. The customer link and password controls occupy a separate column on wide screens.

`src/lib/restaurant-theme.ts` derives surfaces, borders, text, charts, and readable foreground colors from the saved primary and secondary colors. Primary controls navigation, action buttons, and chart colors; secondary controls the page background. Light and dark backgrounds are supported. Overrides in `src/app/restaurant-theme.css` are scoped to each restaurant workspace and its customer pages, so another restaurant and the platform administration retain their own appearance. Customer profile polling also updates the frame colors when saved branding changes.

Migration `0015_public_store_branding.sql` extends the existing public store lookup with primary and secondary colors while retaining active-store/deletion filtering and runtime-role grants. Apply migrations before running this version on another database.

Settings also includes Text color, applied to restaurant/customer main text and links and reflected in the live preview. Explicit choices are used as saved; absent choices retain automatic light/dark text. Foregrounds on primary-color buttons remain independently calculated. Migration 0016_restaurant_text_color_and_logo.sql persists this setting and includes it in public identity and authenticated customer card metadata.

Customer headers use the restaurant's uploaded logo, or its name if no logo is available. Customer card labels and footers also use the restaurant identity. Profile polling updates the header logo/name and text color alongside the saved palette.

Customer sign-in combines a native country menu and local-number entry inside one field border. The closed selector shows ISO region and calling code; the menu shows localized country names. Palestine is selected initially. Phone parsing and calling codes use the pinned libphonenumber-js dependency (https://github.com/catamphetamine/libphonenumber-js); src/lib/phone-countries.json snapshots country labels/order to keep SSR and browser markup identical. Regenerate both locale lists from getCountries/getCountryCallingCode and Intl.DisplayNames when updating the dependency. International phone input remains left-to-right inside Arabic layouts.

Customer profiles lead with a restaurant-branded member ID card: logo, member name, phone, and QR. Two wallet actions sit immediately below the card. Loyalty progress stays in a separate website section and is excluded from installed wallet passes. The member card stacks on narrow screens and respects restaurant colors and text preferences.
