import { useCallback, useEffect, useRef, useState } from 'react';
import { DownloadBlockedError, type DownloadTarget, downloadOriginal } from './download';

/** Una pausa corta entre archivo y archivo: el navegador los guarda mejor de a uno. */
const GAP_MS = 350;

/** En `running`, `done` cuenta las procesadas (bajadas o fallidas); al terminar, solo las bajadas. */
export type BatchState =
  | { status: 'idle' }
  | { status: 'running'; done: number; total: number; waiting: boolean }
  | { status: 'finished'; done: number; total: number; failed: DownloadTarget[] }
  | { status: 'cancelled'; done: number; total: number };

/**
 * "Descargar todas": baja los originales de a uno, en orden, mostrando el avance. Se puede
 * cancelar, y al terminar deja anotadas las que fallaron para reintentarlas.
 */
export function useBatchDownload(prefix?: string) {
  const [state, setState] = useState<BatchState>({ status: 'idle' });
  const controller = useRef<AbortController | null>(null);

  // Si el usuario se va de la pantalla, se corta la descarga en curso.
  useEffect(() => () => controller.current?.abort(), []);

  const start = useCallback(
    async (targets: DownloadTarget[]) => {
      controller.current?.abort();
      const abort = new AbortController();
      controller.current = abort;
      const failed: DownloadTarget[] = [];
      let done = 0;
      setState({ status: 'running', done, total: targets.length, waiting: false });

      for (const target of targets) {
        try {
          await downloadOriginal(target, {
            prefix,
            signal: abort.signal,
            onWait: () => {
              setState({
                status: 'running',
                done: done + failed.length,
                total: targets.length,
                waiting: true,
              });
            },
          });
          done += 1;
        } catch {
          if (abort.signal.aborted) {
            setState({ status: 'cancelled', done, total: targets.length });
            return;
          }
          failed.push(target);
        }
        setState({
          status: 'running',
          done: done + failed.length,
          total: targets.length,
          waiting: false,
        });
        await new Promise((resolve) => setTimeout(resolve, GAP_MS));
      }
      controller.current = null;
      setState({ status: 'finished', done, total: targets.length, failed });
    },
    [prefix],
  );

  const cancel = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
  }, []);

  const reset = useCallback(() => {
    setState({ status: 'idle' });
  }, []);

  return { state, start, cancel, reset };
}

export type SingleState = 'idle' | 'pending' | 'done' | 'blocked' | 'error';

/** Descargar una sola foto (con el aviso si el navegador no la deja bajar directo). */
export function useSingleDownload(target: DownloadTarget, prefix?: string) {
  const [state, setState] = useState<SingleState>('idle');

  const download = useCallback(async () => {
    setState('pending');
    try {
      await downloadOriginal(target, { prefix });
      setState('done');
    } catch (error) {
      setState(error instanceof DownloadBlockedError ? 'blocked' : 'error');
    }
  }, [target, prefix]);

  return { state, download };
}
