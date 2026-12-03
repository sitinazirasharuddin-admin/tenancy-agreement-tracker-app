# Optional agreement details

New and Edit Agreement no longer ask for an agreement reference. New records get an internal unique reference; existing references remain unchanged. All form fields may be left blank and completed later, including manually entered tenants and units on Edit.

Empty tenant/unit values do not create related records. A supplied unit without a property is saved as an unassigned unit. Selecting a property later resolves or creates the unit in that property. Missing status, payment status and stamping days default to preparation, pending and 14. Invalid amounts, reversed lease dates, foreign links and workspace isolation remain checked.

Migration 0014 permits missing details for every status; selecting Completed still confirms closing linked actions. The status guide may suggest missing details but saving no longer requires them. This follows the owner's December 2026 request to permit incomplete saves.

Verification: optional-agreement tests exercise blank/partial input and real PostgreSQL save/update/defaults/link checks. Production migration applied and blank insert verified inside a rolled-back transaction.
