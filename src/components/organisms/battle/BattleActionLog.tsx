import React from 'react';
import { Download, ScrollText } from 'lucide-react';
import { Button } from '../../atoms/Button';
import { Typography } from '../../atoms/Typography';
import ErrorBoundary from '../../common/ErrorBoundary';

interface LogEntry {
  time: string;
  text: string;
}

interface BattleActionLogProps {
  actionLog: LogEntry[];
  onClearLog: () => void;
}

export const BattleActionLog: React.FC<BattleActionLogProps> = ({
  actionLog,
  onClearLog,
}) => {
  const handleExportLog = () => {
    if (actionLog.length === 0) return;
    const dateStr = new Date().toLocaleDateString();
    let md = `# Pokémon D&D Battle Log\n`;
    md += `**Campaign Session Battle Notes** - Generated on ${dateStr}\n\n`;
    md += `| Time | Log Message |\n`;
    md += `| --- | --- |\n`;
    const chronologicalLog = [...actionLog].reverse();
    for (const log of chronologicalLog) {
      const cleanText = log.text.replace(/\|/g, '\\|');
      md += `| [${log.time}] | ${cleanText} |\n`;
    }
    md += `\n\n*Generated automatically by Pokémon DnD VTT Manager.*`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `battle_log_${new Date().toISOString().slice(0, 10)}.md`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <ErrorBoundary>
      <section aria-label="Combat log" className="w-full h-56 lg:w-80 lg:h-auto bg-[var(--bg-panel)] border-t lg:border-t-0 lg:border-l border-[var(--border-subtle)] flex flex-col shrink-0">
        <div className="px-3 min-h-14 border-b border-[var(--border-subtle)] flex justify-between items-center gap-2">
          <Typography component="h2" className="text-card text-[var(--text-core)]">Combat log</Typography>
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" onClick={handleExportLog} title="Export the combat log as Markdown" disabled={actionLog.length === 0}>
              <Download size={16} /> Export
            </Button>
            <Button variant="ghost" size="sm" onClick={onClearLog} disabled={actionLog.length === 0}>
              Clear
            </Button>
          </div>
        </div>
        <ol className="flex-1 p-3 overflow-y-auto custom-scrollbar space-y-1">
          {actionLog.map((log, i) => (
            <li key={i} className="flex gap-3 px-3 py-2 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-body">
              <Typography component="span" className="shrink-0 text-meta tabular-nums text-[var(--text-subtle)]">{log.time}</Typography>
              <Typography component="span" className={log.text.includes('missed') ? 'text-[var(--text-subtle)]' : log.text.includes('damage') ? 'text-[var(--color-danger)]' : 'text-[var(--text-core)]'}>
                {log.text}
              </Typography>
            </li>
          ))}
          {actionLog.length === 0 && (
            <li className="flex items-center gap-2 px-1 py-2 text-body text-[var(--text-subtle)]">
              <ScrollText size={20} aria-hidden="true" />
              <Typography component="span">Nothing has happened yet. Moves and their results appear here.</Typography>
            </li>
          )}
        </ol>
      </section>
    </ErrorBoundary>
  );
};
