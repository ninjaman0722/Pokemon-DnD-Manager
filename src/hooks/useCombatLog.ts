import { useCallback, useEffect, useRef, useState, type SetStateAction } from 'react';
import { updateSession } from '../firebase/db';

export interface CombatLogEntry { time: string; text: string }

const now = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * The DM's combat log, newest batch first. It is saved with the battle session (`sessions/<room>.action_log`) and read
 * back once the session loads, so a page refresh or a hot reload keeps it; a new battle (createSession) starts it empty.
 * `addLog(lines)` adds one batch in the order it happened (the turn's lines, a switch-in and its entry abilities).
 */
export function useCombatLog(roomId: string | undefined, session: { action_log?: CombatLogEntry[] } | null | undefined) {
  const [log, setLog] = useState<CombatLogEntry[]>([]);
  const current = useRef<CombatLogEntry[]>([]);
  const loaded = useRef(false);

  useEffect(() => {
    if (loaded.current || !session) return;
    loaded.current = true;
    const saved = Array.isArray(session.action_log) ? session.action_log : [];
    current.current = [...current.current, ...saved];
    setLog(current.current);
  }, [session]);

  const setActionLog = useCallback((update: SetStateAction<CombatLogEntry[]>) => {
    const next = typeof update === 'function' ? update(current.current) : update;
    current.current = next;
    setLog(next);
    // Not before the saved log is read, or the write would replace it
    if (roomId && loaded.current) {
      Promise.resolve(updateSession(roomId, { action_log: next })).catch(e => console.error('Failed to save the combat log', e));
    }
  }, [roomId]);

  const addLog = useCallback((lines: string[]) => {
    if (lines.length === 0) return;
    const time = now();
    setActionLog(prev => [...lines.map(text => ({ time, text })), ...prev]);
  }, [setActionLog]);

  return { actionLog: log, setActionLog, addLog };
}
