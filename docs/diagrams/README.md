# Diagram sources

Status: PROPOSED, structurally checked; external renderer validation is not claimed.

- [Database Mermaid source](database.mmd), also embedded in [database schema](../DATABASE_SCHEMA.md).
- [Eraser ERD source](database.eraser): paste into an Eraser entity relationship diagram code editor. Uses the documented entity blocks, column types and `>` many-to-one connections from [Eraser syntax](https://docs.eraser.io/erd-syntax).
- [System architecture](../ARCHITECTURE.md).
- [Ingestion](../data-flows/GEOGRAPHIC_PROCESSING_FLOW.md).
- [Spatial analysis](../data-flows/SPATIAL_ANALYSIS_FLOW.md).
- [Scenario editing](../data-flows/SCENARIO_EDITING_FLOW.md).
- [Scenario export](../data-flows/DATA_EXPORT_FLOW.md).

Both ERDs show all 19 proposed tables with essential columns. They are explanatory, not executable DDL. Organization/version/revision composite keys, nullable polymorphic references and deletion guards are detailed in DATABASE_SCHEMA.md; an Eraser edge on revision alone does not imply it is globally unique. No service or external Eraser account was created.
