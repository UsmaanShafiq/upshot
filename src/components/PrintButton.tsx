"use client";

/**
 * PDF export without a headless browser.
 *
 * The original spec called for Playwright rendering the report route
 * server-side. On a $20/month budget maintained by one person that is the wrong
 * trade: it means a custom Docker image or a paid rendering service, and a
 * dependency that breaks on its own schedule.
 *
 * The report is server-rendered HTML with no client JavaScript, so the browser's
 * own print-to-PDF produces exactly the same thing — selectable text, real page
 * breaks, sharp at any zoom. The print stylesheet in globals.css hides the
 * workbench and navigation, so what prints is only the client-facing page.
 *
 * One extra click for the person exporting. Nothing to maintain.
 */

export function PrintButton({ style }: { style?: React.CSSProperties }) {
  return (
    <button type="button" onClick={() => window.print()} style={style}>
      Download PDF
    </button>
  );
}
