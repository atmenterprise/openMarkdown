import { useState } from 'react';
import { forgetConnection, loadConnection, saveConnection } from '../lib/ai/credentials';
import type { Connection } from '../lib/ai/types';

/** The model the user connected, if any. The key is read once and then lives in this state. */
export function useModelConnection() {
  const [state, setState] = useState(loadConnection);
  return {
    connection: state?.connection ?? null,
    remembered: state?.remembered ?? false,
    connect: (connection: Connection, remember: boolean) => {
      const stored = saveConnection(connection, remember);
      setState({ connection, remembered: remember && stored });
      return stored;
    },
    disconnect: () => {
      forgetConnection();
      setState(null);
    },
  };
}
