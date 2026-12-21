# 0008 — No child personal data on the platform

- Status: Accepted · Date: 2026-12-21

## Decision
The platform stores no name, personal ID, photo, class or family situation of any student. Selection records stay inside the school. A disbursement stores only amount, tax, payee *type* (`GUARDIAN` | `ADULT_STUDENT` | `PARTNER_PROGRAM`), the school's internal reference number and a private evidence file with child data redacted. Public reports show recipient counts only above a configurable threshold (default 3). Post photos have EXIF/GPS stripped and the post form warns against identifying details.

## Consequences
+ Minimal legal exposure under the Personal Data Protection law; simpler security.
− Named stories are impossible until the legal basis is confirmed (PRD §9.5) — would need a new ADR.
