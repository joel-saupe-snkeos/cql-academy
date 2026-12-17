Where to go once you've finished the course. Official sources first.

## Specifications

- [CQL specification](https://cql.hl7.org/): the standard itself. Current published version is CQL 2.0.0; most deployed content targets 1.5.x.
- [Author's Guide](https://cql.hl7.org/02-authorsguide.html): the readable introduction from the spec. Great after the crash course.
- [Developer's Guide](https://cql.hl7.org/03-developersguide.html): the full language semantics, types and query rules.
- [Operator reference](https://cql.hl7.org/09-b-cqlreference.html): every operator and function with examples. Bookmark this.

## FHIR implementation guides

- [Using CQL with FHIR](https://hl7.org/fhir/uv/cql/): conventions for CQL + FHIR: libraries, expressions, packaging.
- [QI-Core](https://hl7.org/fhir/us/qicore/): the US profiles used by FHIR-based quality measures.
- [Quality Measure IG (CQF Measures)](https://hl7.org/fhir/us/cqfmeasures/): how measures and libraries are structured and packaged.
- [Clinical Practice Guidelines (CPG)](https://hl7.org/fhir/uv/cpg/): computable guidelines with PlanDefinition and CQL.
- [Structured Data Capture (SDC)](https://hl7.org/fhir/uv/sdc/): Questionnaire expressions, pre-population and calculation.
- [Da Vinci DTR](https://hl7.org/fhir/us/davinci-dtr/): documentation templates and rules (CQL-driven Questionnaires for prior authorization).
- [CDS Hooks](https://cds-hooks.hl7.org/): calling decision support from EHR workflows.

## Tools and engines

- [cqframework / clinical_quality_language](https://github.com/cqframework/clinical_quality_language): reference translator (CQL to ELM) and Java tooling.
- [cql-execution](https://github.com/cqframework/cql-execution) and [cql-exec-fhir](https://github.com/cqframework/cql-exec-fhir): JavaScript engine and its FHIR data source.
- [cqframework / clinical-reasoning](https://github.com/cqframework/clinical-reasoning): Java clinical reasoning operations ($evaluate-measure, $apply…) used by HAPI FHIR.
- [Firely CQL SDK](https://github.com/FirelyTeam/firely-cql-sdk): .NET toolchain for CQL.
- [CQL Language Server](https://github.com/cqframework/cql-language-server): powers editor support such as the VS Code CQL extension.
- [CQL Formatting and Usage Wiki](https://github.com/cqframework/CQL-Formatting-and-Usage-Wiki/wiki): community conventions and patterns.

## Terminology and measure programs

- [VSAC](https://vsac.nlm.nih.gov/): NLM Value Set Authority Center (free account required to download value sets).
- [eCQI Resource Center: CQL](https://ecqi.healthit.gov/cql): CQL news, training and links for the US eCQM community.

## Suggested next steps

1. Install the VS Code CQL extension and type out the examples from [Your First Measure](#/lesson/cc-10).
2. Read a published FHIR eCQM library end to end and look up every unfamiliar operator in the reference.
3. Build test patients as FHIR Bundles and run them through an engine.
4. Rework the [capstone](#/lesson/dd-12) with your own measure idea.
