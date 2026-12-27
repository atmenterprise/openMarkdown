import { useCallback, useEffect, useRef, useState } from 'react';
import { isAbort } from '../lib/ai/errors';
import { openProvider } from '../lib/ai/providers';
import type { ChatRequest, ChatResult, Connection } from '../lib/ai/types';

export type RequestState =
  | { status: 'idle' }
  | { status: 'running'; text: string }
  | { status: 'stopped'; text: string }
  | { status: 'failed'; text: string; message: string }
  | { status: 'done'; text: string; result: ChatResult; seconds: number };

/** One streamed model request at a time. Leaving the component stops the request. */
export function useModelRequest() {
  const [state, setState] = useState<RequestState>({ status: 'idle' });
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const run = useCallback(async (connection: Connection, request: Pick<ChatRequest, 'system' | 'messages'>) => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    const isCurrent = () => controller.current === current;
    let text = '';
    let frame = 0;
    // Replies arrive in many small pieces; showing them once per frame keeps typing in the editor smooth.
    const show = () => { frame = 0; if (isCurrent() && !current.signal.aborted) setState({ status: 'running', text }); };
    setState({ status: 'running', text });
    const started = performance.now();
    try {
      const provider = await openProvider(connection);
      const result = await provider.chat({ ...request, signal: current.signal, onText: piece => { text += piece; frame ||= requestAnimationFrame(show); } });
      if (isCurrent()) setState({ status: 'done', text: result.text, result, seconds: (performance.now() - started) / 1000 });
    } catch (error) {
      if (!isCurrent()) return;
      setState(isAbort(error) || current.signal.aborted ? { status: 'stopped', text }
        : { status: 'failed', text, message: error instanceof Error ? error.message : 'Something went wrong. Try again.' });
    } finally {
      cancelAnimationFrame(frame);
    }
  }, []);
  const stop = useCallback(() => controller.current?.abort(), []);
  const reset = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    setState({ status: 'idle' });
  }, []);
  return { state, run, stop, reset };
}
