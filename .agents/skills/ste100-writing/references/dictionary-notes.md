# Dictionary notes

How the official ASD-STE100 dictionary works, and the rulings that matter in practice. The dictionary itself is copyrighted by ASD and is not reproduced here. This file documents its mechanics and well-established rulings as patterns. For compliance work, get the official dictionary free at asd-ste100.org.

## Structure

The dictionary is Part 2 of the standard. It contains:

- About 900 approved words. Each has ONE meaning and ONE part of speech.
- About 1,200 to 1,700 non-approved words. Each lists approved alternatives.
- Entries are shown in four columns: word (part of speech), approved meaning or alternatives, an STE example, and a non-STE example.

Convention: a word in UPPERCASE letters is approved. A word in lowercase letters is not approved.

Eight parts of speech are used: verb (v), noun (n), pronoun (pn), article (art), adjective (adj), adverb (adv), preposition (pre), conjunction (con).

## Verb forms

Only these forms are legal (Rule 3.2):

- Infinitive
- Imperative
- Simple present
- Simple past
- Simple future
- Past participle, as an adjective only

Dictionary entries for verbs show the legal forms. Example: ADAPT (v), ADAPTS, ADAPTED, ADAPTED. Do not use a form the entry does not list.

## Modal verbs (defective modals)

The dictionary defines exactly these approved modals:

| Modal | Approved meaning | Notes |
|---|---|---|
| CAN (v), CAN, COULD | To be possible, to be able to, or to be permitted to | COULD is listed as a form but the dictionary says explicitly: do not use COULD to show possibility. |
| CANNOT (v) | To not be able to | Approved. |
| WILL (v) | Simple future tense only | No other verb forms. |
| MUST (v) | Obligation | No other verb forms. |

Not approved, with their replacements: may -> CAN, might -> CAN, could -> CAN, shall -> MUST, should -> MUST, would -> restructure ("If X occurs, Y occurs").

The modal ladder from SKILL.md applies everywhere:

| You wrote | STE writes |
|---|---|
| should (requirement) | must |
| should (recommendation) | Delete it, or state it as fact |
| should (inverted conditional) | if |
| may, might, could (possibility) | can |
| may (permission) | can |
| would (hypothetical) | can, or "If X occurs, Y occurs" |
| shall | must |

## Official recurring-errors list (Issue 9 dictionary introduction)

The standard lists the words writers get wrong most often:

| Non-STE | STE |
|---|---|
| however | but |
| therefore | thus, as a result |
| since (= because) | because |
| may (v) | can |
| need (v) | necessary (adj) |
| now (adv) | at this time |
| old (adj) | remaining, used, expired |
| over (prep) | above, on, along |
| people (n) | person, personnel |
| perform (v) | do |
| portion (n) | part |
| press (v) | push |
| reach (v) | get |
| repeat (v) | do … again |
| required (v) | necessary (adj) |
| rotate (v) | turn |
| secure (v) | attach, safety (as applicable) |
| shall (v) | must |
| should (v) | must |
| since (conj) | because |
| test (v) | test (n): "do a test" |
| therefore (adv) | thus, as a result |
| under (prep) | below, in, less than |
| using (v) | use, with |

## Part-of-speech rulings

Each approved word is restricted to one part of speech. Well-documented rulings:

| Word | Ruling |
|---|---|
| test, check, work | Noun only. Use "do a test", "make sure that". |
| oil | Technical noun only. The verb is "lubricate". |
| help | Verb only. The noun is "aid". |
| fall (v) | Physical movement down by gravity only. For a reduction, use "decrease". |
| follow (v) | "To come after" only. Never "obey". Write "obey the instructions". |
| above, below (adv/prep) | Physical positions only. For limits use "more than", "less than". |
| close (v) | Two meanings only: (1) to move together to stop passage, (2) to operate a circuit breaker. Never "close a meeting". |
| about (prep) | "Concerned with" only. Not "approximately". |

## Technical nouns (Rule 1.5)

Terms that are specific to a subject field are legal even when they are not in the dictionary. They must come from the project, the industry, official drawings, or a company terminology database. Examples: propeller, hydraulic pump assembly, discoloration, aural warning system. Software examples: webhook, endpoint, commit, idempotent.

Rules that keep technical nouns under control: one item one name (1.11), do not use them as verbs (1.7), keep them short and clear (1.9), no regional or slang terms (1.10).

## Technical verbs (Rule 1.12)

Verbs that are specific to a subject field are legal when they fall into the standard's categories. Issue 9 defines four categories. The first is manufacturing processes, with sub-groups such as:

- Remove material: drill, grind, mill, ream, unsolder
- Add material: flame, insulate, remetal, retread
- Attach material: braze, crimp, solder, weld
- Change mechanical strength, structure, or physical properties: anneal, cure, freeze, heat-treat, magnetize, vaporize
- Change surface finish: buff, burnish, plate, polish
- Change shape: blend, cast, extrude, spin, stamp

For software, the standard names computer verbs as legal: click, enter, type, tap, copy, cut, paste, delete, save, scroll, sort, validate, boot, debug, download, install, load, process, reboot, update, upgrade, upload.

Rules that keep technical verbs under control: they obey the same grammar rules as other approved verbs (section 3), do not use them as nouns (1.13), and when a dictionary verb does the same job, prefer the dictionary verb (find, not detect).

## Replacement mechanics

When you replace a word, make sure the alternative does not change the meaning, and has the right part of speech. When word-for-word replacement does not work, restructure the sentence (Rule 9.1). Official example:

- Non-STE: "The oil level on the sight gauge must be visible during the test."
- STE: "During the test, make sure that you can see the oil level on the sight gauge."

The approved verb "see" replaces the adjective "visible". To use it, "must be" becomes "make sure that you can".

## Spelling

American English, per Merriam-Webster's Dictionary. Convert British spellings: colour -> color, centre -> center, organise -> organize.

## Consistency

Rules 1.11 and 9.4 work together: one item, one name, through the whole document. The dictionary removes most choices for you (start, not begin or commence). For concepts the dictionary does not cover (config/settings, run/execute), pick one term at the start and use no other.
