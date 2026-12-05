# VitalFlow Blood Bank Frontend

A responsive, self-contained blood bank management interface based on the supplied MySQL schema and sample records.

## Run

Open `index.html` in a modern browser. No package installation or build step is required. The frontend stores changes in that browser's `localStorage`; use the browser's site data controls to reset it to the original SQL sample records.

## Included workflows

- Dashboard metrics, stock overview, urgent requests, and request status updates
- Search, blood group/status filters, add/edit/delete forms, and CSV export for inventory, donors, recipients, requests, donations, and appointments
- Donor age and donation quantity checks based on the SQL constraints
- Seed records for blood banks and hospitals so linked form fields use the corresponding entity

This is a frontend prototype. It does not connect to MySQL or provide authentication or shared server-side storage. Connect the forms and data layer to an API to persist records in the supplied database.
