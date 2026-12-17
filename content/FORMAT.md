# Lesson authoring format

Lessons live in `content/lessons/<id>.md` (ids and titles are in `course.json`). The app has its
own small Markdown renderer, so only the syntax below is supported. Raw HTML is escaped.

## File layout

1. No front matter and no `#` title (the title comes from `course.json`).
2. Open with 1–2 short paragraphs on why the topic matters, then an `> [!NOTE] In this lesson`
   callout listing 3–5 things the reader will learn.
3. 3–7 `##` sections (they become the lesson's table of contents). `###` for subsections.
4. At least two `reveal` blocks ("Predict the result" / "Try it") spread through the lesson.
5. `## Key takeaways` with 4–7 bullets.
6. Exactly one `quiz` block as the last thing in the file, 4–6 questions.

## Blocks

Blocks are separated by blank lines.

- Headings: `## Section`, `### Subsection`.
- Paragraphs: consecutive non-blank lines.
- Lists: `- item` or `1. item`. A line indented by 2+ spaces continues the previous item. No nesting.
- Tables: GitHub pipe tables (header row, `|---|---|` row, body rows). Inline formatting works in cells.
  Write a literal pipe in a cell as `\|`.
- Code: fenced with three backticks plus a language: `cql`, `json`, `xml`, `text`, `bash`.
  Anything after the language on the opening line is shown as a caption, e.g. ```` ```cql Diabetes.cql ````.
  The closing fence is a line that is exactly three backticks.
- Callouts: a `>` block whose first line is `> [!TYPE] Optional title`. TYPE is one of
  `NOTE`, `TIP`, `WARNING`, `KEY` (key concept). Following lines start with `>`; a line that is just `>`
  starts a new paragraph; `> - item` makes a list.

## Inline

`` `code` ``, `**bold**`, `*italic*` (asterisks only, never underscores), `[text](https://…)`.
Internal links: `[Interval Algebra](#/lesson/dd-03)`, `[Timing Lab](#/lab)`, `[flashcards](#/cards)`,
`[cheat sheet](#/cheatsheet)`, `[glossary](#/glossary)`.

## Reveal block ("predict the result")

````text
```reveal Predict the result
Interval[1, 10] overlaps Interval[8, 20]
---
`true`, because the intervals share the points 8, 9 and 10.
```
````

The part before the `---` line is shown as CQL code; the answer (Markdown, no code fences) is hidden
behind a tap. The title after `reveal` is optional (default "Predict the result").

## Quiz block

````text
```quiz
Q: What does CQL compile to?
- [ ] FHIR JSON
- [x] ELM
- [ ] SQL
> CQL is translated to ELM (Expression Logical Model), which engines execute.

Q: What does this return?
  Count({ 1, null, 3 })
- [ ] 3
- [x] 2
- [ ] null
> Count only counts non-null elements.
```
````

- `Q:` starts a question (inline Markdown allowed).
- Lines indented exactly two spaces right after the `Q:` line form a CQL code snippet for the question.
- Options are `- [ ]` / `- [x]`, exactly one `[x]`, 3–4 options. Vary the position of the right answer.
- `>` lines are the explanation shown after answering.

## Flashcards

`content/cards/*.json` is an array of `{ "lesson": "cc-01", "q": "front", "a": "back" }`.
Both sides allow inline Markdown (use `` ` `` for code; `\n` for a line break).

## Writing conventions

- Audience: software engineers who know FHIR basics (resources, profiles, Questionnaire/SDC) but not CQL.
- Tone: friendly, concrete and precise. Short paragraphs; mobile readers.
- Every concept gets a small, realistic CQL example. Keep code lines under ~60 characters where
  possible (phones), breaking long expressions across lines.
- Base examples on FHIR R4: `using FHIR version '4.0.1'` and
  `include FHIRHelpers version '4.0.1' called FHIRHelpers`. Mention QI-Core where relevant.
- Value set URLs: VSAC canonical form `http://cts.nlm.nih.gov/fhir/ValueSet/<OID>`. Use obviously
  illustrative OIDs (e.g. `2.16.840.1.113883.3.464.1003.103.12.1001` for diabetes is real and fine;
  otherwise say "illustrative").
- Use original example libraries; do not reproduce published CMS measures verbatim.
- When the spec is uncertain or version-specific, say so rather than guess.

## Voice

Write like an experienced engineer explaining something to a colleague over their shoulder:
succinct, specific, and plain. Every sentence should teach something.

- Lead with the point. One idea per paragraph, 1–3 sentences. Vary sentence length.
- Cut filler and throat-clearing: no "Let's", "dive into", "delve", "It's important/worth noting",
  "This is where X comes in", "Here's the thing", "The good news is", "In other words",
  "simply put", "at its core", "under the hood", "first-class", "powerful", "robust",
  "seamless", "leverage", "crucial", "game-changer".
- Avoid AI rhythms: "It's not X, it's Y" flourishes, lists of three for cadence, rhetorical-question
  hooks, sections that end by restating themselves, pep talks ("You've got this"), and
  exclamation marks.
- Em dashes: avoid. Use a period, comma, colon or parentheses.
- Bold only true key terms on first use, sparingly. No emoji in prose.
- Prefer a concrete example over an abstract explanation. If the code makes the point, say less.
- Quiz explanations: one or two sentences. Takeaways: short and concrete, not a recap of headings.

## Verified spec facts (checked against cql.hl7.org)

- Current published version: CQL 2.0.0 (R2 STU 1). The core language has been an HL7/ANSI Normative
  standard since 2020; most deployed content (eCQMs) is written against CQL 1.5.x. Fluent functions,
  the `aggregate` clause and `Long` came in 1.5 (trial-use).
- `A overlaps before B`: A overlaps B **and** starts before it (A need not end inside B).
  `overlaps after`: overlaps and ends after it.
- `meets`: one ends immediately before the other starts (successor/predecessor of the point type).
- `starts`: same start, A ends on/before B ends. `ends`: same end, A starts on/after B starts.
- `includes`: A start <= B start and A end >= B end. `properly includes`: includes and not equal.
  `during` is a synonym for `included in`. Any interval operator with a null argument returns null.
- Null boundaries: closed null (`Interval[null, 5]`) means the min/max of the point type (unbounded);
  open null (`Interval(null, 5]`) means the boundary is unknown.
- Queries: a `return` clause returns distinct results by default; `return all` keeps duplicates.
  (Do not make claims about duplicate handling when there is no return clause.)
- `duration in years between` / `years between` counts whole periods; `difference in years between`
  counts boundaries crossed. 2012-12-31 → 2013-01-01: years between = 0, difference = 1.
- `~` on strings ignores case and normalizes whitespace; `=` is exact. `~` never returns null
  (`null ~ null` is true). DateTimes with different precision: `=` returns null, `~` returns false.
- Comparing values of different precision returns null when the shared precision is equal:
  `@2012-01-01 < @2012-01-01T12` is null. (`@2012-01 < @2012-03-15` is true.)
- `Count` ignores nulls (`Count({null, null})` = 0). `exists` is false for an empty list, null,
  or a list of only nulls.
- Month arithmetic respects month lengths; when the day doesn't exist it clamps to the month's last
  day (`@2024-01-31 + 1 month` = `@2024-02-29`).
- `on or before` / `on or after` are synonyms for `same or before` / `same or after`.
- `Skip`, `Take`, `Tail` exist. `expand { Interval[@2018-01-01, @2018-01-04] } per day` gives four
  one-day intervals; `expand Interval[1, 10] per 2` gives points {1, 3, 5, 7, 9}.
- Non-patient context is `Unfiltered` (default when none is declared).
- `Message(source, condition, code, severity, message)` returns `source`, emitting a message when
  `condition` is true (useful for debugging/tracing).
- `/` always produces a Decimal (`10 / 4` = 2.5); `div` truncates, `mod` is the remainder;
  division by zero yields null.
- `+` on strings propagates null; `&` treats null as empty string.
