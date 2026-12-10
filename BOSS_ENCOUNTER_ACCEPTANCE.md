# Boss Encounter read-only acceptance

Use an existing local snapshot or an isolated synthetic browser session. Record version, pass/fail and the synthetic totals only. Leave character names, save paths, raw JSON, inventories and screenshots on the device. No sync, extraction, update or export is needed.

## Installed frontend v0.95 and backend v0.85

1. Check the displayed frontend version and the local GET /api/backend-identity response’s backendVersion. Stop at the matching version gate.
2. Open Skills & devotions → Summon combat evidence → Load combat models. This reads the existing checkpoint via GET /api/pet-combat-models. A schema-1 response with an empty models array should show “0 resolved summon roots”. Record missing coverage as unknown.
3. In an existing Cabalist snapshot, compare the named skills and invested levels from data.skills and mastery names from data.character.masteries with the displayed report. Equipment is reported in data.equipment. If present, inspect each model’s record, spawnGroups, rankPreviews, petLimitRaw, variants and linked attack records. Check resolved flags before interpreting fields. A rank preview selects a candidate database entry. A pet limit gives a ceiling; neither establishes the active population.
4. Backend v0.85 already exposes variant skillEvidence, effectEvidence, attackSpeedRaw, animationRecord and attacks with slots, rankExpressions, slotEvidence and raw fields. Duplicate slots can reference one attack. A delay, cooldown, chance, duration or animation reference cannot establish actual attack frequency, landed hits, buff uptime, resummon downtime or simultaneous active pets. basicAttackTimingKnown is false. Treat absent fields as unavailable.

## Review frontend only — synthetic comparison

Use the later Boss Encounter → Compare UI on the timing review revision. In an isolated browser use a synthetic Necromancer/Occultist report. An empty pet checkpoint suffices because this comparison takes explicit hypothetical sources. These figures are independent of the synced report.

1. Set shared health to 1,000, duration to 1 second and fire resistance and fire reduction to zero. Both sides use one pet and one player source. Set every physical hit and both player fire hits to zero. Leave buffs at 0% and the player intervals at 3 seconds.
2. Set A’s pet fire hit to 10, interval to 0.1 seconds, active time to 0.1 seconds and downtime to 0.2 seconds. Set B’s pet fire hit to 45, interval to 1.5 seconds and downtime to zero. Compare. Expect A to deal 40 across four pet hits and B to deal 45 in one pet hit. Neither kills. The hypothetical verdict favors B.
3. Clear A’s pet fire hit and compare again. Expect “Comparison blocked” and “No winner calculated”. The previous winner must disappear. Repeat at desktop and narrow widths. Use the desktop frontend at both widths; the read-only phone gateway is a separate surface.

The later frontend supplies the workspace and the timing correction. This synthetic comparison needs no boss-record search. Backend v0.86 adds POST /api/boss-record-search for bounded candidate Monster records, with effectiveStatsVerified false. Testing that endpoint requires separate approval and falls outside this checklist. Raw monster fields do not establish level- and difficulty-adjusted target defences.

Source checkpoints: v0.95 frontend a20dd47, v0.85 backend 406c5b9, main fd80e59, timing review ed138c6. Windows integration and real combat cadence remain unverified by these synthetic cases.
