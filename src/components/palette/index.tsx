"use client";

import {
  useCallback,
  useEffect,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { COMMANDS, type Command } from "@/state/commands";
import { Kbd } from "@/components/ui/controls";
import { EmptyState, TextField } from "@/components/ui/fields";
import { Modal } from "@/components/ui/overlay";

/** Display order of command groups. Adding a `Command["section"]` forces a rank here. */
const SECTION_RANK: Record<Command["section"], number> = {
  Product: 0,
  Template: 1,
  Edit: 2,
  Insert: 3,
  View: 4,
  Print: 5,
  App: 6,
};

/**
 * Fuzzy subsequence score: every query character must appear in order.
 * Contiguous runs and word starts rank higher; null when the query does not
 * match at all.
 */
function matchScore(query: string, text: string): number | null {
  let score = 0;
  let qi = 0;
  let prev = -2;
  for (let i = 0; i < text.length && qi < query.length; i++) {
    const char = text[i];
    if (char !== query[qi]) continue;
    score += i === prev + 1 ? 5 : 1;
    if (i === 0 || text[i - 1] === " ") score += 3;
    prev = i;
    qi += 1;
  }
  return qi === query.length ? score : null;
}

function scoreCommand(query: string, cmd: Command): number | null {
  if (query === "") return 0;
  return matchScore(query, `${cmd.title} ${cmd.keywords ?? ""} ${cmd.section}`.toLowerCase());
}

interface CommandEntry {
  cmd: Command;
  order: number;
  score: number;
}

interface CommandGroup {
  section: Command["section"];
  enabled: CommandEntry[];
  disabled: CommandEntry[];
}

function buildGroups(query: string): { groups: CommandGroup[]; navList: Command[] } {
  const entries: CommandEntry[] = [];
  COMMANDS.forEach((cmd, order) => {
    const score = scoreCommand(query, cmd);
    if (score !== null) entries.push({ cmd, order, score });
  });
  const sections = [...new Set(entries.map((e) => e.cmd.section))].sort(
    (a, b) => SECTION_RANK[a] - SECTION_RANK[b],
  );
  const groups = sections.map((section) => {
    const inSection = entries
      .filter((e) => e.cmd.section === section)
      .sort((a, b) => b.score - a.score || a.order - b.order);
    return {
      section,
      enabled: inSection.filter((e) => e.cmd.enabled?.() !== false),
      disabled: inSection.filter((e) => e.cmd.enabled?.() === false),
    };
  });
  return { groups, navList: groups.flatMap((g) => g.enabled.map((e) => e.cmd)) };
}

/** Rows for one group: activatable commands first, disabled greyed at the bottom. */
function CommandRow({
  entry,
  navIndex,
  active,
  onHover,
  onRun,
}: {
  entry: CommandEntry;
  navIndex: number | null;
  active: boolean;
  onHover(navIndex: number): void;
  onRun(cmd: Command): void;
}) {
  const { cmd } = entry;
  const disabled = navIndex === null;
  return (
    <div
      id={`palette-option-${cmd.id}`}
      role="option"
      aria-selected={disabled ? false : active}
      aria-disabled={disabled || undefined}
      onMouseMove={disabled ? undefined : () => onHover(navIndex)}
      onMouseDown={(e) => e.preventDefault()}
      onClick={disabled ? undefined : () => onRun(cmd)}
      className={`mx-1.5 flex items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-[13px] transition-colors ${
        disabled
          ? "cursor-default text-[var(--color-ink-faint)] opacity-50"
          : active
            ? "cursor-pointer bg-[var(--color-accent)]/14 text-[var(--color-ink)]"
            : "cursor-pointer text-[var(--color-ink-dim)] hover:bg-[var(--color-panel-3)] hover:text-[var(--color-ink)]"
      }`}
    >
      <span className="truncate">{cmd.title}</span>
      {cmd.shortcut ? <Kbd>{cmd.shortcut}</Kbd> : null}
    </div>
  );
}

/** Dialog body: mounted only while the palette is open, so state resets per open. */
function PaletteBody({ onClose }: { onClose(): void }) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const { groups, navList } = buildGroups(query);
  const active = navList.length > 0 ? Math.min(activeIndex, navList.length - 1) : -1;

  const runCommand = (cmd: Command) => {
    void cmd.run();
    onClose();
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (navList.length > 0 && e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((active + 1) % navList.length);
    } else if (navList.length > 0 && e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((active - 1 + navList.length) % navList.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const cmd = navList[active];
      if (cmd) runCommand(cmd);
    }
  };

  return (
    <div>
      <TextField
        autoFocus
        role="combobox"
        aria-controls="command-list"
        aria-activedescendant={active >= 0 ? `palette-option-${navList[active]?.id}` : undefined}
        label="Search commands"
        placeholder="Search commands…"
        wrapClassName="[&>div:first-child]:sr-only"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActiveIndex(0);
        }}
        onKeyDown={onKeyDown}
      />

      <div className="mt-2 border-t border-[var(--color-edge)] pt-1">
        {groups.length === 0 ? (
          <EmptyState title="No matching commands" description="Try a different search." />
        ) : (
          <div id="command-list" role="listbox" aria-label="Commands" className="max-h-[320px] overflow-y-auto py-1">
            {groups.map((group) => (
              <div key={group.section} role="group" aria-label={group.section}>
                <div className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--color-ink-faint)]">
                  {group.section}
                </div>
                {group.enabled.map((entry) => {
                  const navIndex = navList.indexOf(entry.cmd);
                  return (
                    <CommandRow
                      key={entry.cmd.id}
                      entry={entry}
                      navIndex={navIndex}
                      active={navIndex === active}
                      onHover={setActiveIndex}
                      onRun={runCommand}
                    />
                  );
                })}
                {group.disabled.map((entry) => (
                  <CommandRow
                    key={entry.cmd.id}
                    entry={entry}
                    navIndex={null}
                    active={false}
                    onHover={setActiveIndex}
                    onRun={runCommand}
                  />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Ctrl/Cmd+K command palette. While closed it only listens for the palette
 * shortcut and never intercepts typing; arrow keys are scoped to the open
 * dialog's search field.
 */
export function CommandPalette() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const close = useCallback(() => setOpen(false), []);

  return (
    <Modal open={open} title="Commands" onClose={close} width="520px"
      footer={
        <div className="flex w-full items-center gap-3 text-[11px] text-[var(--color-ink-faint)]">
          <span className="flex items-center gap-1">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> navigate
          </span>
          <span className="flex items-center gap-1">
            <Kbd>↵</Kbd> run
          </span>
          <span className="flex items-center gap-1">
            <Kbd>Esc</Kbd> close
          </span>
        </div>
      }
    >
      <PaletteBody onClose={close} />
    </Modal>
  );
}
