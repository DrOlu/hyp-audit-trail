## [0.2.3] - 2026-12-27

- **Chain and state fixes**: an unreadable audit path is reported as a broken trail instead of verifying as an empty one;
  malformed external numbers stay schema-safe (finite integers/strings) and still fail verification; control characters
  (including C1/Cs) are cleaned on record. The trail view clears a stale verdict when recording, drops the old combined
  feed while reloading, and keeps live entries visible if the feed reload fails; record inputs gained accessible labels and
  contract length limits.
- Tests: unreadable path, malformed numeric external entry, verdict reset on record.

## [0.2.2] - 2026-12-25

- **Audit fixes**: `record` rejects a whitespace-only action and records single-line, control-character-cleaned fields,
  preventing newline injection and ambiguous field boundaries. `externalEntries` strips a UTF-8 BOM and treats
  non-object JSON lines as unreadable instead of creating blank entries.
- Tests: one-line/blank-action records, BOM and non-object external lines.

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
