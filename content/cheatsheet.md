Everything you reach for daily, on one page. Examples assume FHIR R4 with FHIRHelpers included.

## Library skeleton

```cql
library ExampleMeasure version '1.0.0'

using FHIR version '4.0.1'

include FHIRHelpers version '4.0.1' called FHIRHelpers

codesystem "LOINC": 'http://loinc.org'
valueset "Diabetes": 'http://cts.nlm.nih.gov/fhir/ValueSet/2.16.840.1.113883.3.464.1003.103.12.1001'
code "HbA1c": '4548-4' from "LOINC" display 'Hemoglobin A1c'

parameter "Measurement Period" Interval<DateTime>
  default Interval[@2026-01-01T00:00:00, @2027-01-01T00:00:00)

context Patient

define "Has Diabetes":
  exists [Condition: "Diabetes"]

define "Is Adult":
  AgeInYearsAt(date from start of "Measurement Period") >= 18
```

Declaration order: `library`, `using`, `include`, `codesystem`, `valueset`, `code`, `concept`, `parameter`, then `context` and definitions.

## Literals

| Type | Example |
|---|---|
| Boolean | `true`, `false` |
| Integer / Long | `42`, `42L` |
| Decimal | `3.14` |
| String | `'single quotes'` |
| Date | `@2026-03-15` |
| DateTime | `@2026-03-15T09:30:00.000-05:00` |
| Time | `@T14:30:00` |
| Quantity | `5 'mg'`, `120 'mm[Hg]'`, `3 months` |
| Ratio | `1:128` |
| List | `{ 1, 2, 3 }` |
| Interval | `Interval[1, 10)` |
| Tuple | `Tuple { code: 'x', value: 4 }` |
| Code | `Code '8480-6' from "LOINC"` |
| Identifier | `"Quoted Name"` or `PlainName` |

## Operators

| Kind | Operators |
|---|---|
| Arithmetic | `+ - * /` (always Decimal), `div`, `mod`, `^`, `Abs`, `Round`, `Truncate`, `Ln`, `Exp` |
| Comparison | `= != < <= > >=`, `~` (equivalent), `!~`, `between … and …` |
| Logical | `and`, `or`, `xor`, `not`, `implies` |
| Null tests | `is null`, `is not null`, `is true`, `is false`, `Coalesce(a, b, …)` |
| String | `+` (null-propagating), `&` (null as empty), `Length`, `Upper`, `Lower`, `Substring`, `StartsWith`, `EndsWith`, `Matches`, `ReplaceMatches`, `Split`, `Combine`, `PositionOf` |
| Conditional | `if c then a else b`, `case when c then a else b end` |
| Types | `is`, `as`, `cast … as`, `convert … to`, `ToString`, `ToInteger`, `ToDecimal`, `ToDate`, `ToDateTime`, `ToConcept` |

## Three-valued logic

| A | B | A and B | A or B |
|---|---|---|---|
| true | null | null | true |
| false | null | false | null |
| null | null | null | null |

`not null` is null. Population criteria treat null as "not met". `Count` and `exists` ignore nulls.

## Retrieves

```cql
[Encounter]                                // all encounters for the patient
[Condition: "Diabetes"]                    // filtered by value set (default code path)
[Observation: code in "HbA1c Tests"]       // explicit code path
[Observation: "HbA1c"]                     // filtered by a direct-reference code
[MedicationRequest: medication in "Statins"]
```

A retrieve always returns a list. Filter status, dates and other elements in a query afterwards.

## Queries

```cql
[Encounter: "Office Visit"] E
  let period: E.period
  with [Condition: "Diabetes"] C
    such that C.recordedDate during period
  without [Encounter: "Hospice Encounter"] H
    such that H.period overlaps period
  where E.status = 'finished'
    and period during "Measurement Period"
  return Tuple { id: E.id, start: start of period }
  sort by start desc
```

Clause order: source, `let`, `with`/`without`, `where`, `return` or `aggregate`, `sort`. `return` is distinct by default; use `return all` to keep duplicates.

## Lists

| Need | Use |
|---|---|
| Any non-null element? | `exists L` |
| How many (non-null)? | `Count(L)` |
| Totals and stats | `Sum`, `Min`, `Max`, `Avg`, `Median`, `Mode`, `StdDev`, `Variance` |
| Booleans | `AllTrue(L)`, `AnyTrue(L)` |
| Ends | `First(L)`, `Last(L)` (sort first!) |
| Index | `L[0]`, `IndexOf(L, x)` |
| Slices | `Skip(L, n)`, `Take(L, n)`, `Tail(L)` |
| Exactly one | `singleton from L` (error if more than one) |
| Shape | `distinct L`, `flatten L` |
| Sets | `union` (or `\|`), `intersect`, `except` |
| Membership | `x in L`, `L contains x`, `A includes B`, `A included in B` |

## Dates and times

```cql
Today()                                     // Date, fixed per evaluation
Now()                                       // DateTime, fixed per evaluation
@2026-01-31 + 1 month                       // @2026-02-28 (clamps)
year from @2026-03-15                       // 2026
date from start of "Measurement Period"     // DateTime -> Date
years between @2000-06-01 and @2026-05-31   // 25 (whole years)
difference in years between
  @2025-12-31 and @2026-01-01               // 1 (boundaries)
AgeInYearsAt(date from start of "Measurement Period")
```

Comparisons across precision can be null: `@2026-01-01 < @2026-01-01T10:00` is null.

## Interval operators

| Expression | True when |
|---|---|
| `A before B` | A ends before B starts |
| `A after B` | A starts after B ends |
| `A meets B` | A ends right before B starts, or starts right after B ends |
| `A overlaps B` | they share at least one point |
| `A overlaps before B` | they overlap and A starts first |
| `A overlaps after B` | they overlap and A ends last |
| `A starts B` | same start, A ends on/before B ends |
| `A ends B` | same end, A starts on/after B starts |
| `A includes B` | B lies entirely within A |
| `A during B` | A lies entirely within B (= `included in`) |
| `A properly includes B` | includes and not equal |
| `x in A` / `A contains x` | point x lies in A |
| `start of A`, `end of A`, `width of A` | boundaries and size |
| `A union B`, `A intersect B`, `A except B` | interval set operations |
| `collapse L`, `expand L per day` | merge / split lists of intervals |

Try them in the [Timing Lab](#/lab).

## Timing phrases

```cql
E.period starts during "Measurement Period"
X ends before start of Y
X starts within 3 days of start of E.period
X starts 1 day or less after end of E.period
X occurs same day as Y
X same or before Y          // also: on or before
X during day of Y
```

## Terminology

```cql
C.code in "Diabetes"                 // value set membership
C.code ~ "HbA1c"                     // equivalent code (system + code)
C.code in "SNOMEDCT"                 // code system membership
ToConcept(C.code)                    // CodeableConcept -> Concept
```

Prefer `~` for codes: it compares only code and system, while `=` also compares version and display.

## Types and casting

```cql
O.value is Quantity                  // type test
O.value as Quantity                  // null if not a Quantity
cast O.value as Quantity             // error if not a Quantity
convert 5 'mg' to 'g'                // 0.005 'g'
case
  when C.onset is FHIR.dateTime then ...
  when C.onset is FHIR.Period then ...
  else null
end
```

## Functions

```cql
define function "Interval Of"(p FHIR.Period)
  returns Interval<DateTime>:
  Interval[p.start.value, p.end.value]

define fluent function lengthInDays(e Encounter):
  duration in days of e.period

// Call: "Interval Of"(E.period)   or   E.lengthInDays()
```

## Everyday idioms

```cql
// Most recent observation
define "Most Recent HbA1c":
  Last([Observation: "HbA1c"] O
    where O.status in { 'final', 'amended', 'corrected' }
    sort by FHIRHelpers.ToDateTime(effective as dateTime))

// Its value as a Quantity
define "Latest HbA1c Value":
  "Most Recent HbA1c".value as Quantity

// Adults at the start of the period
AgeInYearsAt(date from start of "Measurement Period") >= 18

// Any qualifying encounter in the period
exists ([Encounter: "Office Visit"] E
  where E.status = 'finished'
    and E.period during "Measurement Period")
```
