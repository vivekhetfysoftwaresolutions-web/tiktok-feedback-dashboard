# TikTok Negative Feedback & Quality Issue Dashboard

A two-page management dashboard for Rex Brown. New weeks are added by uploading Excel files. No code changes are needed.

| Page | Shows |
|---|---|
| Overall feedback | Weekly and YTD totals, outcomes, reasons, stores, trend, platform rates, insights, original records |
| Quality issues | Weekly quality totals, pivot checks, stores, products, heatmap, insights, product register |

## 1. Weekly routine

1. Update the feedback report in Excel.
2. Open the dashboard and select **Upload data**. Choose the file.
3. Check the preview. It lists new, changed and unchanged weeks. Select **Update dashboard**.
4. Upload the quality issue workbook the same way.
5. Open **Data checks** and resolve anything marked Missing or Review.
6. Compare the figures with Excel using `VALIDATION_CHECKLIST.md`.

The dashboard opens on the latest week of feedback records and compares it with the week before.

## 2. File formats

### Feedback report

One sheet with two sections side by side. Columns are found by heading, so keep the headings.

| Column | Heading | Notes |
|---|---|---|
| A | Week | 37 or "Week 37" |
| B | Platform | |
| C | Current | Percentage |
| D | Previous | Percentage |
| E | Difference | Current minus Previous. Recalculated and checked |
| F | Week | |
| G | Order# | **Format as Text.** Excel keeps only 15 digits of a number |
| H | Store | |
| I | Feedback | |
| J | Reason | |
| K | Outcome | |

You can upload the full year, only the new week, or only one of the two sections.

### Quality issue workbook

| Sheet | Contents |
|---|---|
| `Week 37` | Pivot summary with a Grand Total row |
| `37 Data` | One row per record, with Store and Product Name columns. An optional Count column is used if present |

Repeat both sheets for each week. If a sheet is not recognised, choose its week and columns in the upload preview.

## 3. How uploads work

- Weeks in the file **replace** the same weeks already loaded. They are never added twice.
- Weeks not in the file stay as they are. Sections not in the file stay as they are.
- If a week would end up with fewer rows than before, you must confirm it.
- Rows that cannot be read are listed, not hidden. They are left out of totals.
- The last five versions are kept. To undo an upload: **Data checks > Show saved versions > Restore**.
- The files have no year column, so check **Reporting year** when you upload, especially in January.

## 4. Business rules

| Topic | Rule |
|---|---|
| Difference | Current minus Previous, in percentage points (pp) |
| Previous rate | The Previous column of the selected week. If you compare with an earlier week, that week's Current rate |
| Percentages | Count divided by all records in the current selection |
| YTD | Week 1 to the selected week |
| Missing data | Shown as "Data Not Available", never as zero |
| Repeated platform rows | Shown once, with the number of source rows. If values conflict, the first row is shown and flagged |
| Exact repeat records | Kept in totals and flagged |
| Spelling variants | Kept separate. "Group spelling variants" combines them on screen only |
| Store and platform names | Linked only for filtering. Link new names in Data checks |
| Platforms to review | Rate of 0.50% or more, or a rise of 0.10 pp or more. Editable on the page |
| Stores that stopped | At least 20 records, present in four weeks in a row, then absent for four or more |
| Quality totals | Pivot total for weekly comparison, data rows for stores and products. With filters on, data rows |
| Products | Matched on exact name within a store. Similar names are listed for review, never merged |
| Suggested for review (products) | In both weeks without falling, or 3 or more records in the current week |

Text is stored as in the source. Spaces before or after a name are removed; comments are not changed.

## 5. Exports

- **Export** menu: management report (PDF), weekly or YTD records (Excel, CSV).
- Every table has its own Excel and CSV links, which follow the filters.
- Use Excel for order numbers. Excel shortens 18-digit numbers when it opens a CSV.
- Records contain customer comments. Check for personal details before sharing them.

## 6. Two ways to run it

| | Hosted page on claude.ai | `dashboard.html` |
|---|---|---|
| Data kept | With the page, shared by everyone who can open it | In one browser on one computer |
| Who can upload | The owner and people given Editor access | Whoever opens it |
| Sign-in | Claude account, by invitation | None |
| Setup | None | Double-click the file |

See `DEPLOYMENT.md` for access, testing and security.

`dashboard.html` data is lost if browser data is cleared. Always keep the Excel files as the master copy.

## 7. For developers

React, TypeScript, Vite, Recharts and SheetJS. Needs Node 20 or later.

```
npm install
npm run dev
npm run build        # writes dist/index.html, one self-contained file
npm test             # source-data tests need the report, see below
```

Put the report at `data/Tiktok_Negative_Feedback_Report.xlsx`, or set `TIKTOK_REPORT` to its path. Without it, those tests are skipped. They expect the version with 7,781 records up to Week 37.

| Folder | Purpose |
|---|---|
| `src/lib/parse.ts` | Reads Excel and CSV files |
| `src/lib/merge.ts` | Upload preview and week replacement |
| `src/lib/metrics.ts`, `quality.ts` | All calculations |
| `src/lib/checks.ts`, `insights.ts` | Data checks and written insights |
| `src/lib/storage.ts` | Shared, browser and in-memory storage |
| `src/lib/exporters.ts`, `pdf.ts` | Excel, CSV and PDF |
| `src/pages`, `src/components` | Screens and charts |

SheetJS is installed from the `@e965/xlsx` package, a third-party copy of version 0.20.3. The `xlsx` package on npm is an older version with known security issues. The official copy is at cdn.sheetjs.com.

PDF.js is not used: the Excel report reproduces every count in the Week 30 PDF.
