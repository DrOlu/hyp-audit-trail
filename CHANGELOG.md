## [0.2.1] - 2026-12-23

- **Audit fixes**: a blank `actor` on `record` falls back to `agent`; the record form keeps what was typed when
  recording fails; entry rows have unique keys across own and external entries; tests for a blank actor and an
  unreadable audit-file line.

## [0.2.0] - 2026-12-23

- **Renamed**: plugin `hyp.audit-trail` (was `olu.audit-trail`), npm package `hyp-audit-trail`; kind is now
  `hyp.audit-trail.trail`.

## [0.1.0]

### Added

- First version.
