import React from 'react';
import { Swords } from 'lucide-react';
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
    let md = `# ⚔️ Pokémon D&D Battle Log\n`;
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
      <div className="w-full h-56 lg:w-80 lg:h-auto bg-[var(--bg-panel)] shadow-[var(--shadow-card)] border-t lg:border-t-0 lg:border-l border-[var(--border-subtle)] flex flex-col shrink-0 relative z-10">
        <div className="bg-[var(--bg-panel)] p-3 border-b border-[var(--border-subtle)] flex justify-between items-center shadow-md">
          <Typography variant="label" className="flex items-center gap-2 font-black uppercase tracking-widest text-[var(--color-hp-low)]">
            <Swords size={16} /> Combat Log
          </Typography>
          <div className="flex gap-2">
            <button
              onClick={handleExportLog}
              className="text-[10px] text-[var(--text-core)] hover:text-white uppercase font-bold tracking-widest transition-colors cursor-pointer bg-[var(--bg-surface)]/50 hover:bg-[var(--bg-surface)] px-3 min-h-[44px] rounded border border-[var(--border-subtle)] font-semibold"
              title="Export Combat Log as Markdown"
            >
              Export
            </button>
            <button
              onClick={onClearLog}
              className="text-[10px] text-[var(--color-primary)] hover:text-white uppercase font-bold tracking-widest transition-colors cursor-pointer bg-[var(--bg-surface)]/50 hover:bg-[var(--bg-surface)] px-3 min-h-[44px] rounded border border-[var(--border-subtle)] font-semibold"
            >
              Clear
            </button>
          </div>
        </div>
        <div className="flex-1 p-4 overflow-y-auto custom-scrollbar font-mono text-xs space-y-3 bg-gradient-to-b from-[var(--bg-panel)] to-[var(--bg-surface)]">
          {actionLog.map((log, i) => (
            <div key={i} className="flex gap-3 bg-[var(--bg-surface)]/80 p-2.5 rounded border border-[var(--border-subtle)] shadow-sm relative overflow-hidden group hover:border-[var(--border-subtle)] transition-colors">
              <Typography component="span" className="opacity-50 shrink-0 text-[10px] mt-0.5">[{log.time}]</Typography>
              <Typography component="span" className={`leading-relaxed relative z-10 ${log.text.includes('missed') ? 'opacity-50' : log.text.includes('damage') ? 'text-[var(--color-hp-low)] font-bold' : 'text-[var(--text-core)]'}`}>
                {log.text}
              </Typography>
              {log.text.includes('damage') && (
                <div className="absolute left-0 top-0 w-1 h-full bg-[var(--color-hp-low)] opacity-50 group-hover:opacity-100 transition-opacity"></div>
              )}
              {log.text.includes('missed') && (
                <div className="absolute left-0 top-0 w-1 h-full bg-[var(--bg-surface)] opacity-50 group-hover:opacity-100 transition-opacity"></div>
              )}
            </div>
          ))}
          {actionLog.length === 0 && (
            <div className="text-center italic mt-10"><Typography color="subtle">No actions logged yet...</Typography></div>
          )}
        </div>
      </div>
    </ErrorBoundary>
  );
};
