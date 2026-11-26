import type { LabelJob } from "./product";
import type { LabelTemplate } from "./template";

/** Where a print run went. */
export type PrintOutput = "print" | "pdf";

/**
 * One label job that was sent to a printer or exported. The full job is kept
 * so a reprint reproduces the label exactly, even if the catalogue record has
 * since changed.
 */
export interface PrintHistoryEntry {
  id: string;
  /** Epoch ms. */
  at: number;
  output: PrintOutput;
  /** Template name at print time (the template may be renamed or deleted later). */
  templateName: string;
  job: LabelJob;
}

export const PRINT_HISTORY_CAP = 200;

/** Prepend new entries, newest first, capped. */
export function pushHistory(
  existing: readonly PrintHistoryEntry[],
  entries: readonly PrintHistoryEntry[],
): PrintHistoryEntry[] {
  return [...entries, ...existing].slice(0, PRINT_HISTORY_CAP);
}

/** Why a template snapshot was taken. */
export type TemplateVersionReason = "edit" | "printed" | "restore" | "manual";

/** A point-in-time copy of a template that can be restored. */
export interface TemplateVersion {
  id: string;
  savedAt: number;
  reason: TemplateVersionReason;
  template: LabelTemplate;
}

export const TEMPLATE_VERSIONS_CAP = 15;

/**
 * Minimum gap between automatic "edit" snapshots. Autosave fires on every
 * pause in typing; a snapshot per autosave would be noise. One per editing
 * session is the intent: the snapshot holds the state *before* the session.
 */
export const EDIT_SNAPSHOT_GAP_MS = 10 * 60 * 1000;

/** Prepend a version, newest first, capped. */
export function pushVersion(
  existing: readonly TemplateVersion[],
  version: TemplateVersion,
): TemplateVersion[] {
  return [version, ...existing].slice(0, TEMPLATE_VERSIONS_CAP);
}
