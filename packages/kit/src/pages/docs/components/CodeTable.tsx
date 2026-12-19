import type { ReactNode } from "react";

/** A two-column table whose first column is code, such as states or errors. */
export function CodeTable({
  headings,
  rows,
}: {
  headings: [string, string];
  rows: [string, ReactNode][];
}) {
  return (
    <div className="my-4 overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="bg-muted/40">
          <tr>
            {headings.map((heading) => (
              <th key={heading} className="px-3 py-2 text-left font-medium">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map(([code, meaning]) => (
            <tr key={code}>
              <td className="px-3 py-2 font-mono text-xs">{code}</td>
              <td className="px-3 py-2">{meaning}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
