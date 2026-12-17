// Tiny syntax highlighters for CQL and JSON. Output is HTML-escaped and wrapped in token spans.

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const KEYWORDS = new Set(`
library version using include called public private codesystem valueset code concept parameter default context
define function fluent returns external from where return all distinct sort by asc ascending desc descending with
without such that let aggregate starting if then else case when end and or xor not implies is as cast convert to
in contains includes included during overlaps before after meets starts ends properly within of start same less more
than on or between difference duration width size successor predecessor singleton point exists union intersect
except collapse expand per display occurs year years month months week weeks day days hour hours minute minutes
second seconds millisecond milliseconds date time timezoneoffset Interval List Tuple Choice
`.trim().split(/\s+/));

const TYPES = new Set(`
Boolean Integer Long Decimal String Date DateTime Time Quantity Ratio Code Concept Any ValueSet CodeSystem Vocabulary
FHIR System QICore Patient Encounter Condition Observation Procedure MedicationRequest MedicationAdministration
MedicationDispense MedicationStatement Immunization AllergyIntolerance DiagnosticReport ServiceRequest Coverage
Claim Practitioner Organization Location Period CodeableConcept Coding Reference Extension Questionnaire
QuestionnaireResponse Device DeviceRequest Goal CarePlan Task Communication Bundle Library Measure
`.trim().split(/\s+/));

const CQL_RULES = [
  ['com', /\/\*[\s\S]*?\*\//y],
  ['com', /\/\/[^\n]*/y],
  ['str', /'(?:[^'\\\n]|\\.)*'/y],
  ['id', /"(?:[^"\\\n]|\\.)*"/y],
  ['id', /`[^`\n]*`/y],
  ['date', /@(?:T\d{2}(?::\d{2}(?::\d{2}(?:\.\d+)?)?)?|\d{4}(?:-\d{2}(?:-\d{2})?)?(?:T(?:\d{2}(?::\d{2}(?::\d{2}(?:\.\d+)?)?)?)?(?:Z|[+-]\d{2}:\d{2})?)?)/y],
  ['num', /\d+(?:\.\d+)?L?\b/y],
  ['word', /[A-Za-z_][A-Za-z0-9_]*/y],
  ['op', /[<>]=?|!=|!~|[=~^&|]|->/y],
];

export function highlightCql(code) {
  let out = '';
  let i = 0;
  const n = code.length;
  outer: while (i < n) {
    for (const [kind, re] of CQL_RULES) {
      re.lastIndex = i;
      const m = re.exec(code);
      if (!m || m[0].length === 0) continue;
      const text = m[0];
      let cls = kind;
      if (kind === 'word') {
        if (text === 'true' || text === 'false' || text === 'null') cls = 'bool';
        else if (KEYWORDS.has(text)) cls = 'kw';
        else if (TYPES.has(text)) cls = 'type';
        else {
          let j = i + text.length;
          while (code[j] === ' ') j++;
          cls = code[j] === '(' ? 'fn' : '';
        }
      }
      out += cls ? `<span class="tok-${cls}">${esc(text)}</span>` : esc(text);
      i += text.length;
      continue outer;
    }
    out += esc(code[i]);
    i++;
  }
  return out;
}

export function highlightJson(code) {
  return esc(code).replace(
    /(&quot;(?:[^&]|&(?!quot;))*?&quot;)(\s*:)?|\b(true|false|null)\b|(-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)/g,
    (m, str, colon, bool, num) => {
      if (str) return colon ? `<span class="tok-key">${str}</span>${colon}` : `<span class="tok-str">${str}</span>`;
      if (bool) return `<span class="tok-bool">${bool}</span>`;
      if (num) return `<span class="tok-num">${num}</span>`;
      return m;
    },
  );
}

export function highlight(code, lang) {
  if (lang === 'cql') return highlightCql(code);
  if (lang === 'json') return highlightJson(code);
  return esc(code);
}
