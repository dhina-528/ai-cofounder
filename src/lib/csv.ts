import type { Task } from "@/types/task";

const FORMULA_PREFIX_RAW = /^[=+\-@\t\r]/;
const FORMULA_PREFIX_TRIMMED = /^[=+\-@\t\r]/;

/**
 * Escapes a single CSV cell safely, neutralizing spreadsheet formula injection
 * (leading =, +, -, @, tab, or carriage return) and wrapping every cell in double quotes.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '""';
  }

  const raw = String(value);
  const needsNeutralization =
    FORMULA_PREFIX_RAW.test(raw) || FORMULA_PREFIX_TRIMMED.test(raw.trimStart());
  const neutralized = needsNeutralization ? `'${raw}` : raw;
  const escaped = neutralized.replace(/"/g, '""');

  return `"${escaped}"`;
}

export type CsvTaskRow = Pick<
  Task,
  "title" | "description" | "priority" | "category" | "status" | "milestoneId"
>;

/**
 * Builds an RFC 4180-compatible CSV string for task/GitHub issue exports with formula injection protection.
 */
export function buildTasksCsv(tasks: CsvTaskRow[]): string {
  const headers = ["Title", "Description", "Priority", "Category", "Status", "Milestone"];
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(",");

  const rowLines = tasks.map((task) =>
    [
      escapeCsvCell(task.title),
      escapeCsvCell(task.description ?? ""),
      escapeCsvCell(task.priority),
      escapeCsvCell(task.category),
      escapeCsvCell(task.status),
      escapeCsvCell(task.milestoneId ?? ""),
    ].join(",")
  );

  return [headerLine, ...rowLines].join("\n");
}
