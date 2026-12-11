# DawnDesk development handoff — 9 Dec 2026
Current frontend v0.82 commit 7c640bba0b264fce2872b70844a4cc8048152c53; backend v0.77 commit eed993ea570f48fee9b1ab921b00fb5c752b8aeb; tests commit 20259d4b6b52a96c11aeae0c6092d1a78f097dbe.
User wants large consolidated batches toward v1.0, not repeated installation requests. PC can remain off; postpone blueprint extraction (828 deferred) and installation until consolidated local test. Last confirmed local skill coverage 9284/9285, equipment 1198 plus 201 auxiliary, 19 equipment failures. Keep caches intact; no game save modifications or private paths in repo.
Implemented since v0.77: reverse acquisition evidence, named skill lookup cache and refresh throttle, unified roadmap, portable point/farming plans, maximum-weight equipment assignment (250 deterministic fixtures matched exhaustive search), conversion conflict flags, RR categories and acid/elemental matching, summon ambiguity guards. Targeted regression suite passes, not full Windows/browser integration.
Next: verify and expand farming sources; accurate conversion/stacking and set thresholds from real fields; mastery prerequisites, devotion affinities/topology; recipe outputs/ingredients after blueprint extraction; cross-device profile sync respecting private read-only phone gateway; actual end-to-end tests and release docs. Do not claim effective DPS or complete game coverage from indexed counts. Avoid duplicate UI panels and subjective completion estimates.

## Summoner gear review candidate

Base is 0f7be441f9e0bf869b6f150e6392acab969e14ef. The review patch changes frontend scoring and tests. The earlier mastery experiment remains separate pending a real export.

A direct percentage Elemental Damage bonus contributes its full value to each individual Fire, Cold or Lightning comparison. A flat elemental roll does not enter that calculation. Permanent pet bonuses require a direct item-level pet section. Nested pet bonuses on granted skills have unknown uptime. Summoner rankings show raw conversion direction without awarding points because the reports do not establish convertible base damage per minion or the portion consumed by earlier conversion. Explicit equipped conversions remain visible for swap review. Named and timed enemy resistance reductions appear as evidence in their own wording category. Their magnitudes do not contribute to the gear score. These decisions follow Crate's sections on Elemental Damage, Pets, Buffs and Debuffs, and Conversion. [Crate combat guide](https://www.grimdawn.com/guide/gameplay/combat/)

The regression suite uses synthetic item text with the existing tooltip and native-report conventions. The timed elemental and all-resistance wording can be checked against Viper and Acid Spray. Fixture amounts illustrate parsing and do not form a versioned game database. The repository contains no full Windows export with which to validate all indentation variants. [Viper](https://grimdawn.fandom.com/wiki/Viper) and [constellation effects](https://grimdawn.fandom.com/wiki/Constellation)

### Consolidated release-readiness checks

1. In the cloud, run `node regression-tests.cjs`. In Build advice, compare a permanent +12% pet Elemental ring, a proc-only pet bonus and a pet conversion-only ring. Fire should shortlist the permanent ring at 12 default points. Aether should shortlist none. A timed elemental resistance reduction should appear for Fire and disappear for Aether.
2. On Windows, record installed versions and cache counts, export the current profile, and back up the app and its configuration before staging the candidate separately. Use an authorised redacted report through the normal Windows export and sync path. Verify indentation against original tooltips for permanent pet bonuses, granted skills, a named summon modifier, timed resistance reduction and competing conversions. Compare Build advice, Compare and the alternative loadout lab. Record any unexplained rank or missing line before approval.
3. Exercise normal installation, restart and rollback on the staged copy. Confirm the prior frontend/backend pair opens successfully after rollback, the existing profile and plans round-trip, cache counts match the pre-test values and game saves remain untouched. Defer blueprint extraction.
4. Through the existing private phone gateway, open the same report and compare the read-only Build advice results. Check narrow-screen navigation, refresh and disconnection. Verify restricted write/configuration actions are unavailable in the UI and rejected server-side using a disposable staged instance. Record device, versions and results before release.

## Acquisition evidence review candidate

Build advice now uses “Review route” for a guide-listed family with a unique highest equip-eligible tier and manually confirmed access. Equal-level records stay unresolved. The level comes from the backend’s levelRequirement field. This checks the character’s equip level only. Saved access remains keyed by character, area and difficulty.

A complete lootNameN field containing the exact item record identifies a table entry. The inspector also shows up to three directly referencing parent table entries. Presence of either field leaves activation, encounter level, difficulty, enemy and odds unresolved. Check an enemy’s active loot chain and tier conditions in a version-matched, authorised export before confirming an exact drop. Blueprint-only references do not qualify an item for the acquisition shortlist. No extraction is required.

Crate identifies Salazar as the source of the Sovereign Blade family. Its guide does not identify individual DBR tiers. The community route list contains both Tomb of Archon Barthollem and Fort Haron entries for Death-Watcher Pendant. That candidate stays out of the actionable roadmap pending encounter verification. [Crate loot guide](https://www.grimdawn.com/guide/items/the-hunt-for-loot/) and [community MI list](https://forums.crateentertainment.com/t/list-of-mi-locations-updated-for-fangs-of-asterkarn/125553)

During the consolidated Windows check, compare two same-name tiers against the installed auxiliary index. Record the exact item, table, field and any enemy or difficulty evidence available. In Build advice, verify lower-tier ownership, ambiguous same-level records and independent Normal/Elite access. Retain “Review route” whenever any link required to confirm a drop is missing.

## Cabalist army comparison

Build advice → Alternative loadout lab compares the current report with a second DawnDesk complete-report JSON file, or with a snapshot of itself. The comparison keeps only the report fields it needs in browser memory. Both columns use raw, target-independent evidence. Compare two equipped character reports at the same level, difficulty, buffs and target. A missing difficulty is flagged. A conflicting reported difficulty or different character, level or mastery pair blocks comparison.

The union of named mastery and equipment-granted sources shows shared, alternative-only and current-only entries. These are source counts. Summon limits, reported damage components and recharge lines retain their original scope. A changed single numeric damage field can be compared by type on a shared mastery source with simple numeric report lines. Ranges, duplicate fields and nested attacks have no derived change. Unknown grants, scaling and partial coverage need manual review. Named sources may include player-scaling pets, so global pet damage is displayed separately from each source. Pet protection and displayed player resistances have their own comparisons. No per-hit total, army damage index or DPS is computed. [Crate combat guide, Pets and Conversion](https://www.grimdawn.com/guide/gameplay/combat/)

For the consolidated Windows fixture, export two complete reports for the same Cabalist with one documented gear change. Include active weapon set, calculated tooltips on both sides, both native mastery sections, exact summon grants and reported resistances. Record difficulty, buffs, active summon counts and variants, rank and scaling per pet, attack identity, timing, damage components, conversion and enemy mitigation under the same target conditions. Check grant gained and lost in both directions. Verify a stronger reported damage component can coexist with one fewer grant. Missing evidence keeps the army damage result unresolved.

## Canonical build policy — Windows review

Maintain one production branch (main) and one cumulative integration branch (review/summoner-cumulative). Check both refs and current file hashes before each batch, and reconcile changes rather than recreating already-applied patches. Keep the separate mastery patch excluded until explicitly approved. Record the exact tested commit for each Windows session. Do not use the normal automatic updater on the review copy. No additional local installation folders are needed for routine review updates. Retain the existing production installation for rollback until consolidated approval. Never merge or release merely because synthetic tests pass.

Windows self-comparison confirmed five distinct summon sources after the wrapped Revenant description fix. Latest changes recover direct pet blocks from unique saved equipment sections as partial evidence, replace misaligned tables with responsive cards and collapse warnings. Regression suite: 631 assertions in the JavaScript adapter environment. Windows confirmation of latest changes remains pending. Whole-army damage remains unresolved. Do not commit personal reports or initiate blueprint extraction.

## Consolidated army comparison update

Frontend commit 0db2bdc32ac55033bab5380b4100f9b73fb2a4bf; regression suite commit 64bef31bec30d844a4ab7313683e3e313b0997f5. Added arithmetic sums of attributable pet equipment fields by label/unit, explicit missing-side evidence, collapsed identical summon roster, and separate skeleton modifier breakdown. 640 assertions passed using JavaScript adapters, not native Node/Windows. Windows verification of the latest batch remains pending. Do not infer actual summon limits from unreconciled fields or compute whole-army DPS. Existing review folder and launcher remain canonical. Devotion/skill aggregate scope, farming improvements and genuine paired Windows report tests remain outstanding.

## Windows acceptance and release candidate 2

User supplied screenshots of v0.83-preview.1 on Windows: identical reports showed five unique sources and 142% reported all-pet damage; distinct active weapon sets showed 110% versus 142%, Spirit Cannon 86% reported vitality damage versus original loadout Revenant grant, and different skeleton modifiers. These visually confirm comparison behavior, not effective DPS or verified final summon capacity. Latest preview.2 makes bonus labels block-level and visually distinct. 642 assertions passed in JS adapter; native Node execution still pending. Frontend commit fec307592810874ae9644945a770e6d1303560ba. Consolidation PR #1 remains draft. Backend source unchanged. Standalone updater and launcher could not be retrieved at expected repository paths. Outstanding: inventory/stash preservation on latest build, native suite, mobile read-only smoke test, updater rollback verification. No merge/release or new installation until release gates met.

## v0.83 desktop release

- Frontend v0.83, backend v0.77 unchanged. Consolidates summoner equipment advice, farming evidence, and the Cabalist report comparison. Comparison results remain source-scoped; no whole-army DPS is estimated.
- Native Node regressions and the Windows backend self-test passed for the preview code. Windows preview checks confirmed character sync, inventory and stash access, and the new army-comparison layout. The stable build changes only the displayed frontend version from preview.2.
- Isolated Windows tests used the production updater and recovery scripts with pinned release files: checksum rejection, backend approval, update, and byte-for-byte restoration of both prior files passed. No live production migration was part of that test. Back up the frontend/backend pair and settings before updating and verify character sync afterward. To test the restored pair, run the restored extension directly rather than immediately re-running the automatic updater.
- Phone sync is deferred until v1.0. Mastery planning and blueprint extraction are outside this release.

## v0.84 mastery planner release

- The existing Cabalist planner now checks the reported normal cap, available points, and saved versus mastery-report ranks before suggesting an allocation. Missing, duplicate, inconsistent and gear-only evidence stays unresolved. The planner does not modify saves or allocate locked skills.
- Native Node regression suite passed. On Windows, exact preview UI with synthetic reports passed add/remove, normal cap, shared budget, reload persistence, conflicting rank exclusion and zero-point guards. A private real Windows report also verified the zero-point and capped-skill behavior. The stable frontend changes only the displayed version from preview.1. Backend remains v0.77.
- Verified mastery-bar prerequisites and devotion graph/refund checks are separate milestones. Phone sync remains deferred to v1.0.

## v0.85 army break-even release

- Build advice > Alternative loadout lab > More summons or stronger pets? compares a manually defined active army and bonuses. Enter retained/new pet output relative to the average current pet. The break-even threshold answers how much each added pet needs to contribute before the swap wins. The normalized scenario index is not measured DPS and is never populated from counts of named sources or partial bonus totals.
- Native Node tests passed. The Windows browser used the exact draft with a synthetic Cabalist: the six-versus-eight example reported +20.6% under equal-output assumptions, with new pets breaking even at about 31.6% of the average current pet’s pre-bonus output. Weaker new pets reversed the verdict; changed inputs cleared stale output, and invalid retained counts were rejected. Stable frontend changes only the displayed version from the tested preview.
- Backend v0.77 unchanged. No live combat data, game-save edits, automatic DPS estimate or new reports required to try the calculator.

## Mastery prerequisites review on v0.85

All 13 Cabalist planner rows now require exactly one matching character mastery with a positive integer investment before accepting another point. This checks the existing report’s character.masteries[].level. A rank reconciled by the released v0.85 checks remains necessary. Mastery investment alone cannot open a first rank. Both the planner and the atlas show the available mastery evidence.

Crate documents mastery investment unlocking skill tiers and the requirement to learn an active skill before investing in a linked modifier. The atlas joins named skill records to reported skills by display name. The repository has no installed-build identifier paired with a verified selectable mastery tree, tier thresholds and complete parent links. A name match, cap or exported section order cannot establish those relationships. No prerequisite edges or exact tier thresholds were enabled. [Crate character basics](https://www.grimdawn.com/guide/character/character-basics/)

For Windows validation, record the installed game build, expansions and mod configuration. Check the reported mastery value against the in-game bar for both classes. For each proposed first rank collect the mastery-tree record ID, selectable skill ID, required mastery investment, every required parent ID and minimum invested rank (including explicit evidence of no parent), and saved invested ranks independent of gear. Verify one boundary immediately below and at the tier threshold and a modifier with its parent absent and learned. Keep private exports outside the repository.

## Cabalist beta review

In Build advice, a Necromancer/Occultist with Pet & summon focus sees Equip, Farm and Spend a point first. Equip shows a candidate for comparison and the largest positively weighted matched bonus increase when available. A percentage-point delta compares two reported item bonuses. Unmatched fields never supply a zero baseline. Expand the evidence for exact lines, protection and named summon sources. Farm requires manually confirmed access and a unique equip-eligible tier; the encounter drop remains subject to review. Spend a point uses remaining budget, queued ranks, the reported cap and the existing mastery guard. Positive mastery bars agreeing with report headings describe investment only.

Cloud Chromium fixtures at 1280 and 360 pixels covered an owned ring with 4% versus 12% pet Aether Damage, a manually accessible Salazar family route and one available skill point. With a missing equipped tooltip, unchecked Elite access and zero points, each decision stated what prevented action. During Windows review repeat these checks with an authorised report and a real owned candidate.

## v0.86 Cabalist beta release preparation

PR #4 identifies the frontend as v0.86 in the DawnDesk header. The backend remains v0.77. On Windows, check the header after reloading, compare an owned ring against the intended equipped ring, and use Overview → Open farming assistant with the route details initially collapsed.

## Generic single-target boss comparison (separate review branch)

In Build advice, expand Army reports, boss comparison and break-even calculator and supply a second complete report. The same-character, class, level and difficulty checks apply. The preset requires a known matching difficulty. Pick a shared, unambiguous summon source or a supported reported Cabalist player attack. Supply the final direct damage of one type per representative landed hit, hits per attacker over 30 seconds including downtime, and actual active attackers with that profile. Player skills use one attacker. Confirm attack identity and comparable inputs for both setups. The existing report fields identify the source but cannot supply final hit size or activity automatically.

The generic target has a fixed assumed 20% resistance to the selected nonphysical direct damage type on both sides. This common factor cancels in the index. Only the entered component is compared; other skills, summons, physical damage, damage over time, procs and resistance reduction are outside coverage. Current = 100 requires positive baseline output. Missing inputs block the verdict. No absolute or measured DPS is displayed.

For Windows validation, pair two reports for one Cabalist at the same level and difficulty. Keep target, buffs and attack identity fixed. Validate the final typed hit, homogeneous active attacker counts and landed hits over the window for one gear-only and one skill-only change. Log the covered source alongside the other attacks omitted from the result. The cloud tests use deliberately synthetic inputs.

## v0.87-preview.1 resumed development

Resumed on existing boss comparison review branch after Friday's Work limit. Reconstructed candidate frontend from current main v0.86 plus the existing boss prototype; retained main's ring target comparison, matched stat labels, mastery guards and farming navigation. Added conditional component damage over 30 seconds, component scenario DPS and relative index; switching source/type clears previous numeric inputs and confirmation. 751 assertions passed using JavaScript adapter environment, not native Node or Windows. Latest frontend commit 9d27b62820f4f89f3a92cd6ad59372d368dc50b1; tests 0b20470bec589b28592c1b7f5b602997929d0038. Main and backend unchanged. No release until candidate browser/Windows validation; no new installation. Actual whole-army DPS remains unsupported. This branch's content incorporates main fixes but its Git ancestry still diverges; reconcile before release. User authorises manual backend installs when necessary; none needed for this batch.

## v0.87-preview.2 multi-component boss scenario

Frontend 1e7a6523bfdf05ed4344e12e508488945bc3e564, tests 6f3dd31345ad27a3ef9d24f86d129166e019b9b9. Extended existing boss prototype to 1–32 manually verified source/attack/type components, 5–300 second duration, consistent per-type assumed target resistance, explicit confirmation of one-sided source absence, duplicate detection and per-component damage breakdown. No inferred whole-army damage; direct nonphysical damage only. 771 JS adapter assertions passed. Browser/Windows validation and release reconciliation remain pending. Main v0.86/backend v0.77 unchanged. No new local installation or backend update necessary.

## v0.87 main release — experimental boss simulator

User explicitly requested publishing to main while Friday is unavailable. Release candidate rechecked against unchanged v0.86 main and all 771 JavaScript adapter assertions passed. Frontend version v0.87; experimental multi-component simulator is manual and scope-limited. No backend changes. Native Windows/browser validation for this feature remains outstanding; use existing updater and frontend recovery if needed. No game save or database changes. Publish only the reconciled frontend, tests and handoff, retaining all v0.86 fixes.

## v0.88 main release

Added browser-local boss scenario draft save/load/delete, scoped to character/level/masteries/difficulty. Restored data never restores confirmations; changed source availability clears corresponding inputs. Drafts are not exported or sent to the backend. Damage contribution percentages and bars are sorted by absolute damage change. 788 JS adapter assertions passed; native Windows/browser checks outstanding. Existing v0.87 main used as baseline, backend v0.77 unchanged, no new installation or game-save changes.

## v0.89 / backend v0.78 pet combat evidence discovery

New bounded pet record traversal follows candidate summon, creature, skill and animation-related DBR references starting from existing skill index. Retains raw fields/links and a local checkpoint, separate from existing indexes. Exact records only; ambiguous and absent replies tracked separately. Desktop-only explicit batch control (40 records), existing request checks and shared database lock. Frontend 792 JS adapter assertions passed; backend includes expanded self-test, which must run in Windows updater before installation. Actual installed database record schema, animation assets and combat meter export schema not yet validated. No measured or automatic full-kit DPS. Backend commit d072fe4d16b98c107f575d3fea9fcf7729380c03. User must approve backend install.

## v0.90 automatic pet extraction

Windows screenshot confirmed v0.79 routing and checkpoint: 501 seed records, 36 resolved, 490 pending, zero unresolved. Frontend now supports sequential automatic extraction, pause after active request, resume from checkpoint, progress during rerenders, stop on errors or no progress, suppress automatic native report during extraction. Backend unchanged. 802 JS adapter assertions passed. Windows automatic loop not yet verified. User must keep browser tab and backend open. No claim of full combat data coverage.

## v0.91 full-kit evidence coverage

Automatic paired-report roster includes detected summons, supported player attacks, invested skill entries and reported devotion constellations. Ambiguous summons retained in readiness view rather than silently dropped. Additional effects are not counted as independent attacks. No whole-kit DPS claim. Manual calculator remains available. 811 JS adapter assertions passed; Windows rendering pending. Backend v0.79 unchanged. Actual pet-combat-index.json still needed to verify attack records and timing.

## v0.92 combat evidence frontend

Final user checkpoint 1245 resolved, 0 pending, 18 unresolved. Actual data has 3 matching spawn roots (Hellhound and two Revenant roots); other roots need targeted discovery. Backend v0.81 model API now exposed in desktop Skills & devotions with deduplicated ability references and raw fields. 819 JS adapter assertions passed; Windows validation pending. No DPS inference, no re-extraction required.

## v0.93 / backend v0.82 targeted summon root discovery

Scan already discovered top-level Occultist/Necromancer mastery paths in bounded batches, including previously unresolved paths; only exact spawn skill records added. Separate rootChecked/rootUnresolved metadata preserved through subsequent linked extraction. Desktop automatic root scan with pause and progress guards. 827 JS adapter assertions passed; backend self-test added but not executed here. Windows coverage and actual missing roots remain unverified. No whole-kit DPS. Backend commit 179b3eeefd4235de3e3b85ffa9571497a995c623.

## v0.94 rank-entry evidence preview

Frontend integrates v0.84 model rank previews and exact variant references. Raw direct damage fields selected only for consistent literal positive attack rank expressions; rank zero, conflicting or unknown expressions remain excluded. No effective DPS or activation claim. 840 JS adapter assertions passed. Backend v0.84 unchanged; Windows and full archive runtime validation outstanding. No full extraction required.

## v0.95 guarded character rank and gear evidence

Exact recognized display-name matching only. Suggest rank entry when saved invested points plus explicit gear equals report rank and preview exists. Never confirm effective rank or select unknown tags. Isolated additive gear percent scenario on complete pet-scope equipment lines for Pet class only, full min/max required. Explicitly hypothetical, excludes flat/innate/buff/conversion/timing/crit/weapon/mitigation. Malformed maximum no longer treated as missing. 853 JS adapter assertions passed. Backend v0.84 unchanged. Windows runtime and DB semantics validation outstanding. No automatic DPS.

## v0.96 additional damage evidence

Collect explicit direct pet-scope flat damage, conversions and timed damage lines from complete equipped item tooltips, preserve item attribution. Exclude nested conditional effects and partial reports; expose raw timed/conversion/weapon attack fields for consistent positive literal ranks. Not included in effective damage scenario until game semantics verified. Isolated and integrated syntax checks plus 865 JS adapter assertions passed. Windows runtime validation pending. Backend v0.84 unchanged.

## v0.97 explicit mathematical combat scenarios

Added pure component conversion/flat scaling, continuous DoT refresh or independent stack, bounded deterministic attack event calculation; single-pass conversion and weapon fraction explicitly hypothetical. Isolated scenario lab, not automatic character simulation. Expose raw rank-resolved cooldown/recharge/duration without inferring attack interval. 884 JS adapter assertions passed; Windows and game mechanic verification pending. Backend v0.84 unchanged. No whole-army DPS claim.

## v0.98 automatic mastery coverage

Connect synced report rank reconciliation to candidate creature variants and per-variant attack evidence. Zero-probability candidates excluded. No aggregate DPS or item grant identity inferred. 898 adapter assertions passed; Windows runtime and game semantics remain unverified. Backend v0.84 unchanged.

## v0.98.1 synced summon population and item grant candidates

Use existing active equipment snapshot and mastery report rows. Report exact tooltip limit, per-cast and recharge without summing uncertain modifiers. Revenant family paths matched only as candidates; multiple variants and duplicate grants remain explicitly ambiguous. No assumed total count, exact item-to-root binding or aggregate DPS. 910 JS adapter assertions passed; Windows validation pending. Backend v0.84 unchanged.

## v0.98.2 / backend v0.85 innate and buff payload evidence

Inspected actual 1395-record archive: Skill_Passive, Skill_Modifier and Skill_BuffRadiusToggled records plus linked SkillBuff_Passive payloads. Expose explicit slot ownership, raw rank, stat fields, payload path and raw payload arrays; no inherited rank or activation inferred. Preserve weaponDamagePct and conversion fields in attack evidence. 920 JS adapter assertions passed. Backend fixture added, not executed; Windows runtime and game mechanics validation pending. No aggregate DPS or new extraction.

## v0.98.3 player and devotion kit evidence

Refresh existing local skill index when loading combat models; expose all invested non-core-summon mastery abilities and unique named record candidates with raw damage/timing/trigger fields and reported-rank array previews. Preserve constellation report lines without treating star count as proc rank. No activation, binding, verified effective damage or DPS inferred. 932 JS adapter assertions passed. Backend v0.85 unchanged; Windows validation pending.

## v0.98.4 hypothetical boss defence layer

Pure resistance/percentage-point reduction and per-hit physical armour absorption scenario, strict missing-value and duplicate-type protection; constant mean-hit encounter timing and hypothetical kill time. Linked to existing manually entered physical/fire scenario lab. No actual boss stats, other RR categories, actual mitigation order, DoT or combat mechanics validated. 948 JS adapter assertions passed. Backend v0.85 unchanged; Windows validation pending.

## v0.98.5 multi-source encounter scheduling

Bounded deterministic shared timeline, independent source counts/intervals/first hits, per-hit hypothetical defence, proportional simultaneous overkill, health termination, source contribution and timeline sample. Any incomplete source suppresses aggregate. Manual two-source lab only, not automatic character or actual boss simulation. 968 JS adapter assertions passed; Windows and game semantics validation pending. Backend v0.85 unchanged.

## v0.98.6 boss workspace and scenario comparison

Tabbed responsive encounter/compare/diagnostics workspace; synced roster summary and explicit blockers; raw rank details hidden outside diagnostics. Shared target settings and two hypothetical independent-source scenarios with no winner for incomplete inputs. Comparison prioritizes kill then kill time or damage if neither kills. Not actual loadout DPS or boss binding. 981 JS adapter assertions passed; browser visual/Windows testing pending. Backend v0.85 unchanged.

## v0.98.7 automatic source plan

Assemble candidate source rows from mastery variants, active attack slot evidence, reported population, equipment grants, other mastery abilities and constellations. Raw damage and cooldown fields retained, actual population and timing left null. Per-source blockers and duplicate identity protection; no verified scheduler inputs or aggregate result yet. 997 JS adapter assertions passed; Windows runtime and actual mechanics verification pending. Backend v0.85 unchanged.

## v0.98.8 / backend v0.86 bounded local enemy evidence search

Read-only, validated literal record-name query using existing gd-edit interface and sheet lock. Exact monster candidates, bounded 20 resolved paths per request, raw fields only. No claim of boss identity, complete catalogue, level/difficulty scaling or effective statistics. Frontend encounter search and collapsible raw evidence. 1004 JS adapter assertions passed, Python fixtures added but not executed, Windows query semantics pending. No automatic DPS or changes to existing indexes.

## v0.98.9 dynamic hypothetical combat windows

Shared encounter engine supports optional periodic source availability and up to eight periodic pre-mitigation direct-hit damage multipliers per source. Existing inputs default to continuous availability/no buffs. Compare UI exposes optional active/downtime and one buff cycle per source, collapsed by default. Skipped hits counted across full selected window, buffed hits only executed before termination. Synchronized source populations and uninterrupted attack clock are assumptions, not actual pet survival/resummon mechanics; no proc probabilities, aura binding or real timings inferred. 1019 JS adapter assertions passed and inline JS syntax checked. Windows/browser validation pending. Backend v0.86 unchanged.

## v0.98.10 enemy level arithmetic preview

Restricted arithmetic parser for literal values and charLevel, exponent precedence, finite/range checks, no eval. Per-candidate preview for selected stat fields, no difficulty modifiers, linked bio records, stat array indexing or effective stats inferred. No automatic transfer to simulator. 1045 JS adapter assertions passed; inline syntax checked; Windows/browser validation pending. Backend v0.86 unchanged.

## v0.98.11 timing constraints and assumed priority rotation

Preserve cooldown evidence without treating it as an attack interval; flag missing/conflicting cooldown values. Add a bounded single-actor two-ability priority preview in Diagnostics with manually assumed action locks, cooldowns and initial readiness. No automatic attack frequency, AI or effective damage inferred. 1059 JS adapter assertions passed; inline syntax checked. Backend v0.86 unchanged. Windows/browser validation pending.

## v0.98.12 automatic report-based loadout evidence comparison

Compare supported explicit pet-scope percentage bonuses from both reports with unknown-not-zero semantics and per-source blockers. Require matching character/classes/level/known difficulty. No automatic winner, damage delta, or effective DPS. Existing manual comparison retained. 1072 JS adapter assertions passed; inline syntax checked. Backend v0.86 unchanged; browser and Windows validation pending.

## v0.98.13 manual combat observation calibration

Diagnostics supports bounded isolated-source timestamp/damage samples with context and optional assumed interval/hit damage comparison. Strict monotonic times, finite bounds, mean/median/ranges, errors relative to assumed means. No automatic telemetry, persistence, actual in-game observation, verified timings, or binding to the whole-kit scheduler. 1089 JS adapter assertions passed; inline syntax checked. Backend v0.86 unchanged; Windows/browser testing pending.

## v0.98.14 source-linked local calibration library

Save up to 30 validated self-entered observation sets (500 KB serialized limit) in browser local storage, with unique current candidate source IDs, context, timestamps, hit damage and optional assumptions. Load for review and delete with confirmation. Duplicate IDs omitted; stale source not silently rebound. No automatic scheduler binding or effective stats inferred. 1102 JS adapter assertions passed; inline syntax checked. Browser storage interaction and Windows runtime not tested. Backend v0.86 unchanged.

## v0.99 initial stability pass

Reuse one report evidence snapshot during rank-panel construction rather than reparse per model. Fail closed for malformed, oversized, unsupported or unreadable calibration storage; do not overwrite/delete on corrupt reads. Existing valid schema retained. 1110 JS adapter assertions passed; inline syntax checked. Actual performance benchmark, browser storage and Windows testing pending. Backend v0.86 unchanged. No simulator validation claim.

## v0.99.1 Smart farming stability and navigation

Verified Smart farming remains in full Pet & summon Build advice. Add clickable status counts, validate stored difficulty/area access schema and prevent overwrites on unreadable storage. Preserve manual access, exact ownership rules and guide-based route caveats. 1120 JS adapter assertions passed; inline syntax checked. No new farming sources or drop-rate claims; browser/Windows testing pending. Backend v0.86 unchanged.

## v0.99.2 Smart farming tier identity hardening

Deduplicate indexed variants by normalized exact record path. Conflicting levels for a path and unknown levels block automatic tier selection rather than recommending a potentially wrong tier. Preserve unique eligible tiers, tie handling, manual area access, and name-only ownership caveats. 1130 JS adapter assertions passed; inline syntax checked. No new enemy/drop sources verified; Windows/browser testing pending. Backend v0.86 unchanged.

## v0.99.3 bundled combat/farming/performance stability

Surface saved source-ID observation coverage without granting verified status; grouped accessible farming shortlist (not optimal route or drop-rate model); index learned items by normalized name once per farming pass; cache hypothetical per-multiplier defence calculations and exclude neutral buffs from buffed-hit counts. 1147 JS adapter assertions passed and inline syntax checked. Browser, actual performance, game semantics and Windows tests pending. Backend v0.86 unchanged.

## v0.99.4 bundled interface/performance/update guards

Filter inventory before candidate detail calculation and reuse grid candidate metadata; cap artwork hydration to eight workers per generation, stop stale queues, avoid duplicate inventory hydration. Preserve Boss Encounter tab across render; mobile farming category and narrow input styles. Guard live UI updater against concurrent invocation, mobile read-only mode and additional extraction states; validate response and avoid automatic native-sheet start during update. 1160 JS adapter assertions passed; inline syntax checked. Browser runtime, benchmarks and actual updater/rollback tests not run; updater Python source not retrieved. Backend v0.86 unchanged.

## v0.99.5 dedicated farming and boss workspaces

Add direct desktop navigation and mobile Farm/Boss shortcuts, restore Build and Equipment in More, home actions and farming jump fallback. Dedicated Cabalist farming workspace with explicit non-Cabalist coverage notice. Dedicated desktop combat workspace uses existing loaded models, collapses source details and retains diagnostic/extraction access. Phone boss page explicitly limited by existing read-only model pathway. 1170 JS adapter assertions passed; integrated syntax checked. Browser visual and Windows testing pending, backend v0.86 unchanged. No new drop or effective combat claims.

## v0.99.6 automatic encounter configuration

Default all seven combat categories enabled, group detected sources, optional category exclusions, target/difficulty selection and one-button candidate plan plus bounded local enemy search. No inferred effective stats, DPS or kill time; all candidate inputs remain unverified. 1182 JS adapter assertions passed; syntax checked. Browser/Windows testing pending; backend v0.86 unchanged.

## v0.99.7 automatic encounter evidence audit

Normalize report difficulty (including Veteran as a separate selection), invalidate stale preparation output on target/difficulty changes, update category count live, and audit raw damage/timing/population fields and duplicate source identities. Counts are candidate entries, never effective stats. 1191 JavaScript adapter assertions passed; inline syntax checked. No new verified attack scheduling or scaling; browser/Windows testing pending; backend v0.86 unchanged.

## v0.99.8 automatic model loading and source-role candidates

Auto-load existing local models once per character report when opening desktop Boss Encounter (idle only; retry via refresh). Classify explicit raw Skill_Attack/Passive/Modifier/Buff/Spawn/Summon class prefixes with underscore boundaries as candidate roles, not verified activation. Separate effect candidates from attack category; exclude unknown-investment core summon placeholders from enabled sources while retaining incompleteness warning. Preserve other reported mastery summon candidates not covered by four roots. 1210 JS adapter assertions passed, inline syntax checked. No verified damage/rotation or new enemy data; browser/Windows testing pending; backend v0.86 unchanged.

## v0.99.9 shared actor rotation damage

Connect hypothetical priority rotation event starts to the existing army damage scheduler via explicit bounded strictly increasing timestamps, including empty schedules. Two assumed attacks share a single actor lock; damage is mitigated and capped by target health. Diagnostics-only manual hypothetical calculator, not automatic effective combat. 1226 JS adapter assertions passed and inline syntax checked; browser and Windows tests pending. Backend v0.86 unchanged.

## v1.0.0-rc.1 multi-actor hypothetical integration candidate

Multiple independent actor groups with per-actor shared-lock priority rotations, bounded total event budget, synchronized identical copies, target mitigation and pooled simultaneous overkill attribution. Per-actor and per-attack contributions. Diagnostic manual player/summon scenario only; automatic effective stats, actual game AI and boss scaling still unverified. 1244 JS adapter assertions passed; inline syntax checked. Release candidate, not stable. Browser, Windows and updater validation pending. Backend v0.86 unchanged.

## v1.0.0-rc.2 auto-filled raw pet subset scenario

Connect resolved single-variant pet attack candidates with unique positive raw cooldowns and reported population limits to hypothetical multi-actor engine. Reject incomplete groups, duplicates, mixed variants, missing ranges or cooldowns. Explicit assumed lock, uniform resistance, zero armour/reduction, target HP and time window; record-order priority, synchronized copies, first hit at action start. No effective gear, player, granted pets, buffs, procs or actual boss prediction. 1263 JS adapter assertions passed; integrated syntax checked. Updater and launcher files unavailable at expected repo paths; version compatibility, browser and Windows checks pending. Backend v0.86 unchanged.

## v1.0.0-rc.3 isolated gear and raw health scenario integration

Optional comparison of raw pet subset with explicit reported additive non-partial pet-scope damage percentages. Preserve raw baseline and cap applied damage at target health. No effective scaling or upgrade verdict. Propagate population ambiguity and exclude affected groups. Allow explicit transfer of positive raw characterLife arithmetic from selected monster record at assumed level to hypothetical target HP, never as verified difficulty-scaled health. Regression extraction corrected to stop at the next function, avoiding overlapping lexical declarations. 1281 JS adapter assertions passed; inline syntax checked. Browser/Windows/runtime and actual boss/gear validation pending. Backend v0.86 unchanged.

## v1.0.0-rc.4 hypothetical effects integration

Optional bounded generic periodic pre-mitigation damage multiplier and constant uniform percentage-point resistance reduction in auto-filled raw pet subset, disabled by default. Same assumptions applied to both sides of isolated gear comparison; report buffed hits. No game-specific buff/proc binding, stacking, conversion, AI, or effective damage verified. 1295 JS adapter assertions passed; inline syntax checked. Browser/Windows and updater validation pending. Backend v0.86 unchanged.

## v1.0.0-rc.5 farming and loadout evidence integration

Show isolated additive damage multiplier sensitivity only for damage types with explicit all and typed totals on both comparable character reports. No inferred zero or effective DPS. Farming targets show evidence review blockers for slot identity, protected mechanics, owned tier and missing rolled report; retain existing heuristic ordering with no simulated rank. 1310 JS adapter assertions passed; inline syntax checked. Browser/Windows and real game validation pending. Backend v0.86 unchanged.

## v1.0.0-rc.6 isolated conversion experiment

Show existing explicit pet conversion evidence alongside an optional single-rule direct-hit conversion scenario. Conserve min/max damage, merge destination type, reject unsupported types and invalid fractions; never chain or automatically apply competing reported conversions. Separate from gear comparison. Uniform resistance means conversion alone does not change total damage. 1319 JS adapter assertions passed; inline syntax checked; HTML 444946 bytes below 500000-byte launcher limit. Actual game conversion scope/order, conditional procs, Windows/browser and updater runtime remain unverified. Backend v0.86 unchanged.

## v1.0.0-rc.7 typed hypothetical target defence

Optional explicit resistance per direct damage type, armour and absorption profile for raw pet scenario, isolated gear and conversion comparisons. Fail closed for missing relevant defences; uniform mode remains default. No actual boss resistance import or difficulty scaling. 1330 JS adapter assertions passed; integrated syntax checked; HTML 447125 bytes below 500000 byte launcher limit. Windows/browser and game validation pending. Backend v0.86 unchanged.

## v1.0.0-rc.8 conditional trigger candidates

Extract bounded explicit percentage chance-on-event lines from invested mastery and constellation report evidence; retain owner, trigger and chance, preserve unknown devotion rank and identity. Show conditional candidates in combat kit and proc category, never schedule them or infer effective activation. Equipment proc extraction and actual event/binding/cooldown resolution pending. 1344 JS adapter assertions passed; inline syntax checked; HTML 448754 bytes below launcher limit. Windows/browser and in-game validation pending. Backend v0.86 unchanged.

## v1.0.0-rc.9 equipment trigger evidence

Extract explicit conditional trigger lines from complete equipped-item tooltips, preserving owner, slot and parent context. Weapon/off-hand trigger extraction requires resolved active-hand tooltip; partial and ambiguous reports excluded. Include candidates in existing combat kit and proc category. No inferred proc record, rank, event rate, damage or uptime. 1357 JS adapter assertions passed; inline syntax checked; HTML 449842 bytes below 500000-byte launcher limit. Windows/browser and game validation pending. Backend v0.86 unchanged.

## v1.0.0-rc.10 conservative conditional-effect gear protection

Block conservative automatic swap suggestions for current equipment with supported positive conditional trigger lines, even when alternative text matches, because effect equivalence is unverified. Surface trigger review on farming targets without changing heuristic order or claiming DPS. 1367 JS adapter assertions passed; inline syntax checked; HTML 451331 bytes below 500000-byte launcher limit. Actual proc equivalence, runtime and game validation pending. Backend v0.86 unchanged.

## v1.0.0-rc.11 conditional activation sensitivity

Prepared encounter includes enabled reported proc candidates and optional expected activation calculation with explicitly assumed independent regularly spaced eligible events, initially ready and deterministic cooldown. Bounded probability recurrence, no inferred event rate, actual binding, damage, uptime or whole-kit total. 1379 JS adapter assertions passed; inline syntax checked; HTML 454145 bytes below updater limit. Windows/browser and game validation pending. Backend v0.86 unchanged.

## v1.0.0-rc.12 encounter workflow and coverage review

Show per-category candidate coverage and explicit unresolved/disabled status after preparation, quick links to raw subset diagnostics and hypothetical comparison, proc trigger context in source details, invalidate cached proc selection on encounter edits, validate selection index, and reuse assembled kit in diagnostics rather than recomputing skill index. 1390 JS adapter assertions passed; integrated syntax checked; HTML 455738 bytes below updater limit. Browser/Windows runtime, actual performance and effective combat remain unverified. Backend v0.86 unchanged.

## v1.0.0-rc.13 encounter state hardening

Respect category exclusions in raw summon, optional gear, conversion and generic effect calculations. Clear prepared proc candidates on category changes, reset and rerender. Invalidate raw enemy evidence on target/difficulty or manual record query edits and discard stale asynchronous results by generation. Preserve last queried fragment on rerender. 1400 JS adapter assertions passed; integrated syntax checked; HTML 457136 bytes below updater limit. Browser/Windows and actual mechanics validation pending; no verified whole-kit simulation. Backend v0.86 unchanged.

## Frontend source migration — compatibility stage

Production stays RC13 and index.html remains byte-for-byte identical. New frontend/shell.html, frontend/styles.css, frontend/core.js are build-time source files; scripts/build-frontend.cjs reassembles a single legacy-compatible bundle with --check mode. Edit sources and rebuild together; index.html remains the distribution artifact. Exact reconstruction, inline syntax and 1400 JS adapter assertions verified. No runtime module loading or backend changes. The existing 500000-byte release guard stays until local updater migration is verified. Windows, live updater and real game tests pending.

## Frontend source migration — combat workspace separation

Move contiguous pet extraction, combat modelling and Boss Encounter workspace source into frontend/combat.js; build inserts it at its original position before skillDatabasePanel. This is build-time separation, not runtime ES modules. Generated index.html remains exactly identical to RC13; 1400 JS adapter assertions and build --check adapter passed; integrated JS syntax checked. Legacy 500000-byte guard retained pending installed updater verification. No backend or data changes.

## Frontend source migration — farming workspace separation

Extracted the contiguous farming source and nearby workspace navigation into frontend/farming.js. Build-time marker insertion preserves the RC13 distribution exactly. Verified reconstructed HTML equality, integrated JavaScript syntax and all 1400 regression assertions in the JavaScript adapter (not native Node). No runtime or backend change. Publish source-only; no new app version or Windows installation. Native browser/Windows validation of RC13 remains outstanding.


## RC14-QA — consolidated candidate
Review branch only; production RC13 and legacy guard untouched. Candidate label v1.0.0-rc.14-QA. 1749 JavaScript adapter assertions, 523012 UTF-8 bytes; source assembly and integrated syntax checked. Veteran selection shares Normal campaign access, no save flag detection or Veteran scaling verified. Timed multi-skill buffs, RR stacking and joint scenarios are hypothetical; proc uptime assumes independent fixed eligible events and nonoverlapping duration, cooldown formula flat then percent is assumed. No automatic effective DPS, live proc binding, verified farming routes or effective ranks claimed. Windows QA: use isolated copy, native node scripts/build-frontend.cjs --extended and --extended --check, node regression-tests.cjs, test real UI updater 2.0 and backup, actual Veteran flag, same-character gear and skill rank reconciliation, observed skeleton capacity/recharge, real proc binding and timing, two verified accessible farming routes, mobile and desktop layouts, console/network and no production changes. Do not promote stable until gates pass; keep unsupported outputs explicitly experimental.


## RC15-QA — RC14 defect correction candidate
Review branch only. 1792 JS adapter assertions, 528770 UTF-8 bytes, integrated syntax checked; native Windows build and browser tests pending. DD14-03/04/05/06/07/08/09/10/11 corrections: implicit encounter mode follows farming preference with explicit override; source conflicts withheld; tolerant timing boundary; timed RR cap evaluated at sampled attacks; user-declared RR source identities; stale proc input invalidation; ambiguous tiers withheld and identical duplicates deduplicated; weapon-hand safeguards with two-handed numeric comparisons withheld; discovery preferences stored locally per character. DD14-01 mitigated with campaign versus manual/unknown session provenance, no backend automatic flag extraction verified. DD14-02/G1 remain release blockers, no independently verified effective ranks or scheduling. Boss workspace shows readiness first, collapses source and rank evidence, labels advanced simulation lab. Retest all RC14 defects on isolated Windows copy, verify actual updater, exact candidate hashes, native build --extended and --extended --check and regression-tests.cjs, and retain legacy guard. Check real item class/handedness metadata, actual skill hover ranks and save flags, controlled Veteran encounters and two exact accessible farming routes. No production promotion or original save writes. Do not claim verified combat performance.


## RC16 paired-loadout calibration (development)
1857 adapter assertions; 531814 bytes. Redacted native A/B excerpts from gd-edit (observed game 1.3.1.2 x64) support invested rank semantics for five sampled structured skills. Will of the Crypt is text only. Separate diagnostic paired-export estimate for matching saved/report rank, explicit gear and bounded normal cap; no promotion to candidate agreement, automatic combat input or verified effective rank. Missing gear/cap, duplicate records and differing saved/report ranks withhold this estimate. The +10 bound is a conservative diagnostic guard, not independently verified universal cap. B observations are tester transcriptions without retained named screenshots; measured recharge/DPS absent. Conditional cooldown fixture agrees with displayed/transcribed 9.1/11.6 and 14.9/18 seconds; no universal formula claim. Raw last-difficulty 16 remains unmapped without a Normal control. Shepherd's Call constellation allocation is not proc rank; live tooltip and export cooldown disagree. Backend v0.87 Python self-tests and native Windows tests outstanding. Review only, production untouched.


## RC16-QA candidate — review branch only
1901 JS adapter assertions; 539960 UTF-8 bytes. Backend candidate 0.88 preserves exact gd-edit show last-difficulty field as unmapped diagnostic, not Veteran detection. Frontend distinguishes campaign label, manual session selection and unknown raw field; paired report matching does not verify session. Boss Encounter remains experimental, no automatic verified winner or DPS. Paired ranks, supporting lines and devotion activation evidence are diagnostic. Native Node, Python self-test (including new raw-field cases), Windows disconnect, browser and updater checks pending. Do not merge or install production; no save edits or blueprint extraction. Verify RC15 defects and real paired exports, controlled Normal/Veteran comparison and mobile read-only access. Missing measured cooldowns and proc uptime remain blockers for verified automatic simulation.


## RC17-QA — targeted final validation candidate
Frontend v1.0.0-rc.17-QA, backend v0.89, 540199 UTF-8 bytes, 1903 adapter assertions. RC16 independent Windows QA reported 1901 native assertions, six RC15 fixes passed, one partial, no established P0/P1, two P2 findings. DD16-01: shared single-response operation handler releases locks and delivers outside computation exception scope; mobile proxy also separates upstream fetch from delivery. DD16-02: clean-checkout self-test explicitly injects a nonoperational test updater; real runtime still imports installed update_ui. New Python tests must be run natively; do not call them passed until executed. Verify all changed desktop POST routes with isolated stubs, malformed body handling, contention, disconnected and unrelated transport errors, plus mobile GET delivery failures and POST denial. No extraction or save modification. Complete real A/B reports through visible export/import workflow, and physical phone via existing private gateway; do not claim verified route drops, automatic Veteran, measured cooldown, uptime or DPS. RC16 native tests do not certify RC17. Review branch only; no stable sign-off or production update.


## v1.1.0-dev.1 — isolated combat development
Branched from validated RC17 5e3a70549a023894be331b31017341c0b6a7c4b5; no changes to RC17 or main. 1914 adapter assertions, 542079 bytes. Automatic attack scheduling evidence table exposes raw cooldown candidates, exact attack/creature records, reported limits and missing inputs. Never substitutes cooldown for attack cadence or summon cap for variant population. No automatic damage output. Native Windows validation outstanding. Next: source-bound measured attack observations, variant counts and explicitly hypothetical schedule preview.


## v1.1.0-dev.2 — source-linked rotation preview
1930 JS adapter assertions; 545916 bytes. Group unique attack identities by summon name and exact creature variant. Single-creature priority preview requires explicit timing for every action; raw cooldown is displayed only, never automatically assigned. No population or damage inference. Native browser tests pending. RC17 and main untouched.


## v1.1.0-dev.3 — simultaneous source-linked summon schedule
1954 JS adapter assertions; 550842 bytes. Explicit per-variant counts, all-action timing assumptions and shared reported-limit guards when unambiguous. Counts are synchronized copies, no actual variant population, attack AI, damage or eligibility inferred. Unknown limits flagged; unlinked grants excluded. Native browser validation pending. RC17 and main untouched.


## v1.1.0-dev.4 — calibrated creature preview
1969 adapter assertions; 553861 bytes. Separate diagnostic mapping from saved/report/explicit gear to candidate summon rank and matching cached variant previews. Attack rank still evaluated from creature attack expression, not copied from summon rank. No automatic combat input promotion, damage scaling or timing inference. Native browser validation pending. RC17 and main untouched.


## v1.1.0-dev.5 — equipment-only creature damage illustration
1983 adapter assertions; 556390 bytes. Candidate direct ranges can display hypothetical scaling from reported global pet percentage aggregates only. Explicit scenario helper accepts separately identified local/global percentage and conversion assumptions, rejects duplicate IDs, unsupported scopes and overconversion. Conversion-before-scaling is an assumption. Automatic local/conversion integration withheld because aggregate/source overlap and applicability are unresolved. No DPS or effective damage claim. Native browser validation pending. RC17 and main untouched.


## v1.1.0-dev.6 — batches 6–8 evidence groundwork
2004 adapter assertions; 559692 bytes. Scoped supporting buff report, local equipment identity/conflict diagnostics and devotion reported-field completeness integrated into creature preview. No activation, local modifier application, aggregate overlap resolution, actual trigger identity, event rate or proc uptime inferred. These are evidence layers, not completed automatic buff/devotion engines. Native browser validation pending. RC17 and main untouched.


## v1.1.0-dev.7 — batches 9–11 initial integration
2029 adapter assertions; 563835 bytes. Boss raw health and defence evidence separated from effective stats. Constant net damage lifecycle UI and source-linked schedule integration helper (not yet wired to army UI) with synchronized variants, continuing action clocks and assumed instant full-health replacements. No automatic boss scaling, damage integration, actual survival or DPS inferred. Native browser validation pending. RC17 and main untouched.


## v1.1.0-dev.8 — paired rank-specific attack comparison
2040 adapter assertions; 566618 bytes. Alternative Loadout Lab pairs cached creature attacks by exact summon/variant/record, compares complete matching raw direct damage types only and withholds ambiguous or missing ranges. Requires cached combat models; does not start extraction. No automatic winner, effective damage, mitigation, population or timing claims. Native browser validation pending. RC17 and main untouched.


## v1.1.0-dev.9 — encounter workflow organisation
2048 adapter assertions; 568396 bytes. Boss presets are record search fragments only, not exact identities. Target-first preparation, grouped collapsed diagnostic tools, mobile POST search guard and raw-lab navigation. Browser interaction and responsive layout not yet independently tested. No automatic prediction promotion. RC17 and main untouched.


## v1.1.0-dev.10 — context-bound calibration evidence
2063 adapter assertions; 570704 bytes. Optional structured self-declared character, loadout, target, difficulty, game version and attack rank fields; exact context-match helper, legacy storage compatibility and invalid partial-entry guard. No automatic application or telemetry verification. Native browser validation pending. RC17 and main untouched.


## v1.1.0-dev.11 — unified explicit summon scenario
2082 adapter assertions; 573025 bytes. Integration helper connects source-bound rotation, explicit equipment modifiers, survival filtering and target mitigation with shared health timeline. Partial selected direct attacks only; not wired to UI, not automatic calibration or verified DPS. Native QA pending. RC17 and main untouched.


## v1.1.0-dev.12 — unified encounter UI and contextual review
2091 adapter assertions; 577543 bytes. Unified explicit scenario accessible inside prepared simultaneous summon schedule. Explicit per-variant lifecycle, target mitigation and assumed all-pet percentage; clears results on input changes and clears prepared plan on target invalidation. Contextual calibration match count surfaced on observation analysis; no automatic application. Partial direct summon damage only, native browser interactions and Windows QA pending. RC17 and main untouched.


## v1.1.0-dev.13 — opt-in evidence-assisted scenario inputs
2102 adapter assertions; 580300 bytes. Explicit user actions copy unique raw cooldown candidates, assume full reported capacity for single resolved variants, or copy reported aggregate All pet percentage. No automatic variant split, no inferred attack cadence, no verified gear total or boss stat. Existing nonblank timing/bonus fields preserved; zero populations may be intentionally excluded and require review. Native QA pending. RC17 and main untouched.


## v1.1.0-dev.14-QA — consolidated development candidate (not stable)
2116 adapter assertions; 581651 bytes. Population fill preserves intentionally edited zero counts; repeatability review compares matching observation sets independently without pooling cross-session gaps. Syntax and adapter pass only. Native Windows, browser and actual gameplay validation pending. RC17 and main untouched.

### Independent QA gates
- Fetch exact candidate commit; rebuild frontend and compare bytes; native Node regression suite; Python self-test in clean and installed environments.
- Isolated copy of actual character reports and cached combat models. No production updater, database extraction or blueprint actions. Verify paired rank/attack comparisons, prepared encounter, optional fill, untouched vs manually edited zero, stale-result invalidation, explicit unified scenario (including missing damage/defence/timing), and responsive layouts.
- Test legacy and context-bound observation storage, mismatches, duplicates, per-set repeatability, corrupt storage protection. Confirm no automatic application or verified DPS claim.
- Controlled gameplay only with user participation: isolated source, exact rank, loadout, target, difficulty and game version; repeat observed landed-hit sets. Keep actual cadence, effective boss stats, uptime and whole-army DPS unverified until evidence supports them.
- Report PASS/FAIL separately for software integration, actual gameplay calibration and physical phone. Hold stable release and do not merge; RC17 physical iPhone gate remains separate.


## v1.1.0-dev.15-QA — independent QA corrections
2144 adapter assertions; 583419 bytes. Dev.14 remains HOLD. DD14-001 tolerant half-open summon lifecycle predicate in both integrated paths; exact reported decimal fixture yields 200 damage / 2 starts. DD14-002 rejects identical saves and deduplicates repeatability (old duplicates retained for review). DD14-003 paired attack ranks displayed separately. DD-SF-001 indexed base title hover and keyboard/tap inspection reuse base panel; owned roll identity remains separate. Native browser retest required, including artwork, touch, exact tier and stash regression. RC17 physical gateway pass scoped; RC17 unchanged and tooltip fix must be backported on separate candidate before stable approval. Actual Cabalist automatic attack linkage and effective enemy lookup remain unresolved. No production changes or verified DPS.


## v1.1.0-dev.16-QA — conditional rank linkage
2159 adapter assertions; 584378 bytes. Automatic coverage accepts the existing narrowly scoped paired-export conditional rank estimate when strict rank agreement is absent and an exact unique preview exists. Reject duplicate previews/variant identities. Preserve separate creature attack rank, conditional provenance and unverified status. Actual level-48 save linkage, Revenant root identity and boss searches require independent retest; no verified scheduling or damage promotion. Dev.14 HOLD, RC17/main untouched.


## v1.1.0-dev.17-QA — exact item-to-summon identity
2166 adapter assertions; 584956 bytes. Exact active Grimoire record carried into grant evidence; known itemSkillName root chosen only for exact evidenced base record and unique grant/model. Missing or duplicate identity remains unresolved. No automatic granted attack scheduling. Boss alias parser patch already committed; Windows backend and UI retest pending. RC17/main untouched.


## v1.1.0-dev.19-QA — local blueprint evidence library
2173 adapter assertions. Backend v0.92. Optional local complete-index/blueprint-index.json, recipe-dependency-graph.json and learned-blueprint-evidence.json (Friday's evidence copies, not committed game data). Existing legacy index fallback. Pool-selectable archived positive learning evidence and unknown filter, output references and raw structured recipe inspection. No live formula detection, material solver, craftability or guaranteed random output. Batch 18 v0.91 search fixtures and new backend remain native QA pending. Do not run extraction to load existing evidence. RC17/main untouched.


## v1.1.0-dev.20-QA — conditional recursive material planner
2189 adapter assertions; backend remains v0.92. Actual graph schema inspected: ingredients quantity/alternatives/missing, direct versus forced output, outputQuantity and raw cost. Optional explicit alternative selection, unique direct-output recursion, shared stock allocation and surplus, cycle/depth/visit/quantity guards. Counts only explicit stack-count on bag/stash coordinates; missing counts excluded, pool selection self-declared. Multiple producers and random output withheld. No live learning, crafting eligibility or optimization claim. Native browser/Python and full real graph replay pending. RC17/main untouched.


## v1.1.0-dev.21-QA — Smart Farming exact record graph
2199 adapter assertions; backend v0.93. Read-only reverse graph endpoint and on-demand exact-record chain inspector in curated/discovered farming, item inspection, blueprint inspection and missing material rows. Bounded 4 edges/40 expanded targets/120 chains and 2s deadline. Conservative role labels, no promotion to verified route or ranking. Source effective identity checked; edge layer provenance unavailable in current reader, shared parent expansion may omit alternate paths; not exhaustive. Existing route, owned-roll and tooltip behavior retained. Added Python synthetic fixtures (not executed here); native full graph replay, actual tooltip/browser and Windows QA pending. RC17/main untouched.


## v1.1.0-dev.22-QA — Smart Farming interaction polish
2211 adapter assertions. Per-panel acquisition request isolation, keyboard focus preview, touch title inspection retained, tooltip clears on render and hydrates only its artwork. Indexed farming/base inspector art uses exact bitmap or exact record cache key instead of name-based/native owned-roll fallback. Unresolved art deliberately shows placeholder. Priority labels reflect existing evidence status, not DPS or route efficiency. Browser/physical iPhone and actual image mapping QA pending. RC17/main untouched; no stable backport yet.


## v1.1.0-dev.22.1-QA — Smart Farming decision-first UX
2225 adapter assertions. Review-now shortlist based on existing evidence status (not guaranteed upgrades or route efficiency), search/slot/access/tracked filters, clear action, explicit mechanics warning, collapsed source details and optional local database name/path search with exact-record acquisition controls. Existing curated/discovery/ownership logic preserved. No automatic campaign inference or exact drop-rate claims. Search is desktop-only, bounded to existing API; full index and browser tests pending. RC17/main untouched.


## v1.1.0-dev.22.2-QA — Smart Farming owned/crafting alternatives and area navigation
2243 adapter assertions; 616350 bytes. On-demand owned-roll review uses unique slot, eligible reported level, exact base and full calculated equipped tooltip; matched build gains with losses, unmatched effects, protected mechanics, trigger and attribute warnings. No automatic swap or DPS verdict. Optional exact direct-output recipe lookup with archived formula pool evidence, material planner entry, excludes random/forced outputs. Area filtering and jump from grouped route leads. Desktop recipe lookup only; actual inventory coverage, real graph schema, mobile and native browser QA remain pending. RC17/main untouched.


## v1.1.0-dev.22.3-QA — unified Smart Farming workspace and session plan
2262 adapter assertions; 624128 bytes. Dedicated Equipment, Blueprints, Materials and Farming plan views, reusable recipe panel, grouped curated destination leads and tracked-only scope, jump to equipment, exact-record checklist with acquisition/craft inspection. Explicit save of resolved missing-material calculation snapshot, character-scoped local storage, validated quantities/identity and replacement confirmation; no live stock depletion or inferred completion. Desktop-only full database/blueprint operations; mobile has Equipment, Materials and Farming plan. Existing raw evidence and comparison safeguards retained. No verified route efficiency, actual full index replay, native or physical-device validation. RC17/main untouched.


## v1.1.0-dev.22.4-QA — acquisition source review and convergent paths
2273 adapter assertions; 629109 bytes; backend v0.94. Preserve alternate reverse paths with per-query adjacency and identity memoization and bounded expansion. Added synthetic convergent/cyclic graph fixture (native Python pending). Distinct source grouping, source-first shortlist scan (not upgrade or expected-value ranking), short-lived character/sync-scoped graph cache with in-flight deduplication and explicit refresh during shortlist scan. All references remain raw, edge layer provenance unresolved. Browser, actual database and physical-device QA pending. RC17/main untouched.


## v1.1.0-dev.22.5-QA — Smart Farming mobile and render-state refinement
2289 adapter assertions; 633818 bytes; backend unchanged v0.94. Smart Farming avoids status-only polling redraws; same-save/view draft, stable expanded-section keys, focus/caret and scroll preservation on full redraw. Database search results reconstructed from raw memo only for matching character/sync/view; real sync prompts refresh rather than showing stale evidence. Blueprint progress/button state repainted in its farming view. Small-screen controls and narrow-screen wrapping. No gateway expansion, no live mobile database operations, no restoration of in-flight result HTML or previous inventory action indices. Native browser/phone tests and performance benchmarks still required. RC17/main untouched.


## v1.1.0-dev.22.6-QA — progression-aware tracked objectives and manual sessions
2311 adapter assertions; 642288 bytes; backend v0.94 unchanged. Exact tracked-record current ownership, future-level/unknown indicators and higher eligible curated-tier review with explicit replacement confirmation; no auto upgrade or deletion. Save/difficulty-scoped manual session snapshot of tracked records, level at start and review marks, independent of reported ownership; corrupt data preserved. No inferred acquisition time, kills, drop counts or route efficiency. Non-curated higher-tier inference withheld. Local browser storage only. Native Windows/phone/real-index QA still pending; RC17/main unchanged.


## v1.1.0-dev.22.7-QA — saved campaign progression evidence
2327 adapter assertions; 648005 bytes; backend v0.95. Read-only gd-edit show teleporter-points/0..2 and tokens-per-difficulty/0..2 during existing export; exact resolved paths, contiguous index rows, missing/malformed output unknown. Source format inspected in GrimDawn-max/gd-edit printer/show/gdc source and FAQ. Normal/Veteran share Normal lists, Elite and Ultimate isolated. Direct destination riftgate evidence (Hidden Laboratory, Darkvale Gate), nearby riftgate hints for other five curated families; no nearby-only auto access, quest-gated dungeon or boss completion inference. Tri-state area override preserves existing booleans; optional named reported difficulty when manual selection absent. Raw token list is not interpreted as quest completion. No quest .gdd reader, expansion completion inference, actual drop eligibility or live session verification. Need Friday real gd-edit output for all six paths and native Python/browser QA. RC17/main untouched.


## v1.1.0-dev.22.8-QA — campaign evidence correction
2344 adapter assertions; 652128 bytes; backend v0.96. Addresses DD-CAMP-001..004 from Friday's Dev.22.7 audit. Separate per-difficulty GDD files read through bundled gd-edit Clojure decoder from bounded private copies; exact raw counts, tokens and three audited base-game quest/task identities only. Full local quest-definition join, state semantics, entrance/faction/difficulty unlocks and live spawn/drop verification remain unresolved. No automatic access promotion from raw quest states. Unknown difficulty no longer defaults to Normal; manual/named selection is a preview. Empty vs unresolved riftgates distinct. Windows fixture connections use explicit closing + transaction context. Save signature includes the three quest files during export; separate quest-only watcher trigger not established. Added native parser fixtures but full native Windows rerun and actual GDD subprocess compatibility pending. No copied character-specific progression or proprietary archive committed. RC17/main untouched; HOLD.


## v1.1.0-dev.22.9-QA — audited source identities and ownership-aware farming
2364 adapter assertions; 657671 bytes; backend v0.96 unchanged. DD-SF-003/004: distinguish Warden and Thall'Nosh phase-2 direct records; Ravok raw pendant chain, hostile Death's Vigil requirement and non-equivalent Archon table; no faction inference. Seven small static audited enemy/table/item identity sets, labeled historical 1.3.1.2 audit; exact matching only, not live version or drop verification. DD-SF-005: exact equipped tier keep/compare, new Owned future tier action only for exact higher indexed family with reported calculated future requirement in inventory/stash; excludes urgent shortlist, preserves manual lower-tier option and route warnings. Defense deficit context, both ring slots separately; no base-to-roll combat upgrade inference. Actual save/browser/native QA pending. 22.8 full quest identity/entrance interpretation still incomplete. RC17/main unchanged; HOLD.

## Backlog — Smart Skill Planner and Smart Respec Advisor (user-approved)
After Smart Farming corrections 22.10 and independent consolidated 22.11 QA, prioritize Batch 23:
- 23.1: complete installed mastery-tree graph, exact skill IDs, tier/mastery thresholds, parent links, normal/ultimate rank caps, legal first ranks; validate per game version.
- 23.2: rank-by-rank marginal effects and meaningful breakpoints, summon counts, cooldowns, cost/scaling; reconcile saved hard points and gear bonuses; unknown effects withheld.
- 23.3: next 1/3/10/20 points, mastery investment and legal prerequisite routes; goals army size, damage, survival, balanced, bossing and clear speed; equipment and defensive evidence, transparent multi-objective tradeoffs.
- 23.4: Smart Respec Advisor: suggest legal refunds and reinvestments, conserve point budget, account for mastery restrictions, dependent skills, equipment-granted skills, rank caps, protected summon mechanics, and verified costs. Before/after effects and exact action order, lock user-selected skills, flag changes after sync, no automatic respec or save writes. Compare candidate plans against keeping current build; do not assume more damage when unsupported.
- 23.5: future level roadmap and Smart Devotions: affinity/connected-star prerequisites, refund legality, proc bindings, separate point budgets and costs. Replan after level or equipment changes; advisory only.
- 23.6: evidence-supported combat scenario comparisons, no fabricated DPS or kill times.
- 23.7: all installed masteries, mobile UI, independent native and in-game QA. Gate expansion on verified tree/rank data and exact version; no stable promotion until consolidated acceptance.

22.9 follow-up: require exactly one explicit Required Player Level in the calculated owned roll; missing or repeated values cannot suppress an ordinary route lead. 2366 adapter assertions, 657831 bytes. Native QA pending.


## v1.1.0-dev.22.10-QA — search projection, exact artwork and tooltip lifecycle
2385 adapter assertions; 660281 bytes; backend v0.97. DD-SF-002: single bounded read-only SQL candidate-first materialized CTE, unique effective/source identities, explicit timeout/busy/missing/schema/unreadable states; retryable failures not memoized. Requires SQLite >=3.35; no source index mutations or permanent projection build. Native fixture and actual Windows cold benchmark pending. DD-SF-001: canonical full texture paths, exact owned DBR tooltip fallback only, conflicting references withheld, deterministic expansion artwork precedence, encoded asset URLs and failed-image retry; no flattened/name-based artwork fallback for exact indexed items. Record-bound title inspection, Escape dismissal, keyboard preview stability, modal suppression and larger touch targets. Actual Salazar PNG presence and browser focus sequence not verified. Native regression, physical iPhone and 22.8 GDD integration still pending. RC17/main unchanged; HOLD. Next 22.11 independent consolidated QA before Batch 23.


## v1.1.0-dev.22.12-QA — combined 22.12A/B corrective batch
2421 adapter assertions; 660366 UTF-8 bytes; backend v0.98. Independent 22.11 evidence on c80f0228: native JS 2385, stock Python clean/installed passed, 466 quests/882 tasks/150 tokens, 38 exact art tiers and seven recommendation classifications passed. Two P1 partials and cold-search partial remain; archived converter failed separately. DD-CAMP-002: portable profile preserves absent/unknown difficulty, exports manual state only, keeps true/false access overrides. Previously corrupted profiles cannot automatically distinguish an old fabricated Normal from intentional Normal; review/reset manually. DD-CAMP-001: app.py is not tracked; extension attaches a quest-only signature monitor to the existing export wrapper, detects create/delete/change, requests existing localhost refresh endpoint (no parallel export), rate limits retries, withholds campaign evidence on concurrent changes. Actual installed endpoint/worker scheduling and character switch need native Windows retest. DD-SF-002: persistent small derived metadata search SQLite sidecar built in background, atomic publication, source signature validation (WAL disables sidecar), original read-only; source query forces candidate-first identity lookups; fallback preserves timeout labels. First-ever projection build not a proven cold speedup, actual Windows benchmark pending. DD-SF-ARCH-001: current extractor rejects uniform opaque images during decode/cache validation; legacy decode-art-v2.py not in repository, not edited or regenerated; correct current artwork retained. Added stock Python tests, not executed as whole here; no production installation, source data or saves changed. 462/874 quest identity expansion and unsupported semantics remain pending; no production promotion. Batch 23.1 may proceed after targeted retest of P1 fixes, using 333 tree rows discovery with thresholds/parents unverified.

22.12 follow-up: corrected enemy fixture expectation (duplicate effective identity remains excluded), validate derived table schema before reuse and rebuild on missing table. Isolated native Python/SQLite 3.46.1 synthetic fixture (97,611 generated base rows plus override/duplicate/Crucible/enemy controls) passed seven exact search equivalence checks, original source SHA-256 preservation, stale-cache invalidation and missing-table repair. Projection build 342 ms, derived 0.8–25.9 ms across synthetic queries; source 28.9–86.5 ms. Not a Windows or full native suite benchmark. No frontend change.


## v1.1.0-dev.23.1-QA — mastery discovery explorer (foundation, not legal planner)
2444 adapter assertions; 672389 UTF-8 bytes; backend v0.99. Original Friday discovery JSON verified against SHA-256 manifest (669541 bytes, 8545c3e6f66d9ae5ae2ea8f5d36facbd3f5fe9a603cc8b59e6b1af83b2a7b136). 10 mastery groups, 333 exact tree rows/cap candidate identities, 329 unique panel matches; four Berserker tree-only skills. 63 Cabalist tree rows including training. All 333 threshold/parent/first-rank rules unresolved. Desktop explorer loads the exact original file via local browser picker (SHA-256 checked) or backend read-only endpoint from complete-index/mastery-discovery.json (copy the original file to that name in local DawnDesk ROOT; raw game evidence not committed). Session-only frontend; optional source file remains local; no mobile endpoint expansion. Exact root/cap source distinction and raw buff/pet links, unique scoped name report comparison only. Zero parent edges/thresholds inferred; no first-rank, mastery spend, refund, rank curve or DPS calculation from this file. Existing point planner remains unchanged. 22.12 P1 Windows retest remains mandatory before promotion. Native Python self-test, actual desktop file replay and browser/mobile QA pending. Next 23.2: rank curve and exact prerequisite evidence, targeted in-game controls before legal allocation/refund engine. RC17/main/production untouched; HOLD.

23.1 real-source structural audit correction: the 333 rows are slots, not distinct skills. 325 distinct identities, 321 distinct one-button matches (329 slot-level matches); 8 repeated slots across five exact skills in Demolitionist/Nightblade/Inquisitor/Berserker. Identical repeated records retain slot membership but share one evidence node; conflicting repeats rejected. Cabalist 63 distinct records unchanged. 2448 adapter assertions, 673080 bytes. Exact source structural checks performed independently; full desktop browser import still pending.


## v1.1.0-dev.23.2-QA — exact raw skill curve and change-point inspector
2468 adapter assertions; 680311 bytes; backend v1.00. Branch was already on 23.1 (8f0f6090); continued rather than repeating. Read-only desktop /api/mastery-skill-curves requires original manifest-checked mastery-discovery.json and local complete SQLite index. Uses audited exact tree root and linked field IDs, matches effective layer and stored rawHash against audit, rejects ambiguous/changed records; bounded zlib JSON [fieldName,typeCode,value] decoder from complete-index diagnostics, numeric fields only, duplicate fields withheld, zero/negative/scalar retained. No proprietary curve records committed. Per-record UI compares adjacent 1-based raw array entries and lists change points; array length vs raw caps is a candidate axis only, never confirmed rank/effective stat. No wrapper stacking, skill legality inference, automatic allocation/refund, whole-army DPS or mobile endpoint expansion. Existing planner unchanged. Native Python fixtures added, actual local schema replay/Windows browser and 22.12 P1 retest pending. Next targeted validation of mastery thresholds, exact parent edges and verified rank axes before safe 23.3 allocations; 23.4 refund legality after that. RC17/main/production unchanged; HOLD.


## Batch 23.3/23.4 — isolated allocation/refund validation foundation (not UI-enabled)

Code commit 7e7f26cf72db991c39703521f94e856e17606398. New scripts/skill-plan-preview.cjs contains pure target validation and deterministic action sequencing. 423 assertions passed in JavaScript V8 tool execution against the exact serialized functions; not native Node, no existing full regression rerun. Native command: node scripts/skill-plan-preview.cjs. No frontend/backend version bump (23.2 / 1.00), no generated bundle changes. Caller must authenticate complete version-matched graph and hard-point snapshot; verified flags are not cryptographic authentication. The engine checks unique exact IDs, explicit hard ranks including zero, graph completeness contract, acyclic same-mastery dependencies, thresholds, caps, stale snapshot revision, point conservation, locked skills, ordered dependent refunds and verified fixed per-rank refund costs. Explicit target only: no automatic optimal allocation, effect valuation, skill rank curve interpretation, future levelling or live game integration. Refunds blocked if consent, cost model or funds missing. A general interleaved refund/invest solver and non-fixed global refund schedules remain unsupported; engine fails closed. Synthetic fixtures only, no actual game rules asserted. Existing planner remains unchanged. HOLD: RC17/main/production untouched.

### Friday native evidence handoff before live integration
- Test exact code commit using isolated native Windows installation, stock JS/Python regression and new self-test. Reconcile any later branch head. Run pending 22.12 P1 quest-only refresh and unknown-difficulty profile round-trip checks plus real cold/warm search benchmark.
- Reuse local audited discovery and complete index. Export a version/expansion/mod-scoped manifest with hashes of exact tree, UI button, cap and linked DBR sources. Distinguish slot from unique skill; 325 distinct identities, 63 Cabalist records, 321 unique panel matches. Do not infer prerequisites from position, names or raw candidate tier fields.
- For Cabalist first, resolve training IDs and exact selectable skill IDs, explicit minimum mastery investment, ALL parent constraints (or positive evidence for no parents), invested caps vs gear-enhanced caps, locked/one-point restrictions, and rank-index axis for each relevant numeric field. Include unsupported/ambiguous fields and provenance. Confirm boundaries immediately below/at threshold and parent below/at required rank in a disposable test character or non-mutating UI inspection. Record version and screenshots/evidence of controls, no edits to original saves.
- Validate complete hard-point snapshot with explicit zero ranks, point budget, active mastery identities, gear contributions separately and revision identity. Missing skill is not zero. Verify source data against in-game tooltip ranks and at least one summon-count, cooldown and damage breakpoint.
- Determine actual mastery refund floor, refund restrictions, dependent skill behavior and whether cost varies globally or by rank. Do not map to fixed cost model without proof; record costs and scope. Preserve original save/stash/configuration; no proprietary raw DBRs or private character data in GitHub.
- Return sanitized graph evidence, rank-axis evidence, snapshot schema examples, refund-rule evidence, native regression logs, and SHA-256 manifest. No live allocation/respec recommendations until authenticated evidence and UI acceptance pass. Follow-up: integrate graph verifier, authenticated revision mapping, explicit target preview and only then goal-based 1/3/10/20-point recommendations.



## Batch 23.3/23.4 follow-up — bounded goal search and explicit respec comparisons

Goal engine commit 423b1cfcb9323445e2f2ec595e669e687ffb5f44; respec comparison commit 201b6995f38a74bbddaa9424bb1a5f66e8d9a67d; recycled-point action limit correction a441b4df437f7142819a76143288944fec6d65b9; sparse refund-cost rejection 10bd4fd70d0f01e56c4c86080b3ba5b5ecc79508. Reran exact source functions in isolated V8: 424 foundation + 144 goal + 27 respec = 595 synthetic assertions passed. No native Node/Windows or existing full adapter suite rerun. Native commands: node scripts/skill-plan-preview.cjs; node scripts/skill-goal-plan.cjs; node scripts/skill-respec-compare.cjs.

Goal search (scripts/skill-goal-plan.cjs): accepts 1/3/10/20 requested points, limits to available unspent hard points, and supports army-size, damage, survival, balanced, bossing, clear-speed model identities. Requires an authenticated context-specific additive utility model with explicit signed integer utility at every hard rank including rank zero for every graph node; model hash, graph hash, installed version and snapshot revision must match the relevant supplied identities. Verified flags alone do not authenticate. No default weights or fabricated game effects. Enumerates legal point-addition states, deduplicates by rank vector, preserves intermediate zero/negative utility routes when within beam, permits keeping points, provides per-skill deltas and exact ordered actions via independent legality replay. Bounded beam and transition count; reports pruning/truncation and never claims global optimum after pruning. Independent exhaustive comparison of 30 small synthetic utility sets across four horizons. Future unearned points and nonadditive synergy not modelled.

Respec comparison (scripts/skill-respec-compare.cjs): at most 100 explicit candidate targets, compares total utility gains and losses against the best found no-refund plan using same net new-point horizon, counts recycled points, enforces consent, protected skills, refund count and cost ceiling, rejects illegal or unaffordable targets, sorts by model utility then cost/refund count. Does not auto-generate respec targets. Reports if no-refund search was bounded; never claims actual DPS or general optimality. Fixed rank refund schedules only. Correction counts both refund and reinvest actions and rejects sparse costs.

HOLD. Frontend remains dev.23.2; backend v1.00. Existing live planner, bundle, main, production and RC17 unchanged. Next: authenticate local Cabalist evidence and verify contextual effective-rank utility (including equipment and summon mechanics); implement desktop preview UI with model evidence/revision gating; expand verified refund cost model and candidate generation only if supported; then devotion graph and native/phone validation. Prior Windows quest/profile P1 and cold-search retest remains required. Do not publish or install as stable.
