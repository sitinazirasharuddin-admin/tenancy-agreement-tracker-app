# Workspace design refresh — December 2026

A shared pink/purple visual system in `app/workspace.css` refines the existing Candy theme. It loads last so the legacy styles remain available without mixing unrelated work into this release.

- Compact sidebar and breadcrumb; one clear page title with contextual actions.
- Smaller dashboard summary and property cards; long tenant names wrap in tables and mobile cards.
- Grouped optional agreement fields: tenant/property, rental/area, workflow/dates, stamping/payment, notes. Sticky modal heading and save actions.
- Consistent property folders, submission cards, team settings and account forms.
- At 760px and below: bottom navigation, collapsible account menu, single-column forms, two-column summaries and agreement cards. Inputs use 16px text and primary touch controls are at least 44px tall.
- Native Word paste dialog adopts the same spacing and surfaces. Company logo is preserved.

No schema, account policy, authorization, calculation or persistence changes. Internal references remain hidden from titles and optional saves remain supported.

Validation: production build and TypeScript; existing agreement/Word-paste regression suite. Automated browser preview was unavailable during this session due to the local browser runtime failing to start; visual viewport checks are still outstanding.
