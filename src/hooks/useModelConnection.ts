import { useState } from 'react';
import { forgetChoice, loadChoice, saveChoice } from '../lib/ai/credentials';
import type { Connection } from '../lib/ai/types';

/** The model the user connected, if any. The key exists only in this state, so a reload forgets it. */
export function useModelConnection() {
  const [connection, setConnection] = useState<Connection | null>(null);
  /** Last provider and model, to make reconnecting quick. */
  const [choice, setChoice] = useState(loadChoice);
  return {
    connection,
    choice,
    connect: (next: Connection) => {
      setConnection(next);
      setChoice(next);
      saveChoice(next);
    },
    disconnect: () => {
      setConnection(null);
      setChoice(null);
      forgetChoice();
    },
  };
}
