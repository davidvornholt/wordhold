import { useRef, useState } from 'react';
import { AudioRecovery } from '../src/features/import/ui/audio-recovery';
import { finishAudioRecovery } from '../src/features/import/ui/audio-recovery-navigation';
import { PageLayout } from '../src/shared/ui/page-layout';

type Deferred = {
  readonly promise: Promise<void>;
  readonly resolve: () => void;
  readonly reject: (cause: unknown) => void;
};

const makeDeferred = (): Deferred => {
  let resolve: Deferred['resolve'] = () => undefined;
  let reject: Deferred['reject'] = () => undefined;
  const promise = new Promise<void>((accept, decline) => {
    resolve = accept;
    reject = decline;
  });
  return { promise, resolve, reject };
};

type RecoveryView = 'dashboard' | 'stack' | 'verification';

export const DeferredAudioRecoveryFixture = () => {
  const activeRef = useRef<boolean>(true);
  const deferredRef = useRef<Deferred | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<RecoveryView>('verification');
  const retry = () => {
    const pending = makeDeferred();
    deferredRef.current = pending;
    setBusy(true);
    setError(null);
    finishAudioRecovery({
      finishNavigation: () => {
        setView('dashboard');
        return Promise.resolve();
      },
      refreshOverview: () => Promise.resolve(),
      retry: () => pending.promise,
      shouldNavigate: () => activeRef.current,
    })
      .catch(() => setError('Pronunciation unavailable'))
      .finally(() => setBusy(false));
  };

  if (view === 'dashboard') {
    return (
      <PageLayout backControl={null} title="Übersicht">
        {null}
      </PageLayout>
    );
  }

  if (view === 'stack') {
    return (
      <PageLayout backControl={null} title="Seiten im Stapel">
        <button onClick={() => deferredRef.current?.resolve()} type="button">
          Resolve pronunciation
        </button>
      </PageLayout>
    );
  }

  return (
    <PageLayout
      backControl={
        <button
          className="inline-flex min-h-11 w-fit items-center gap-2.5 font-[650] focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-3"
          onClick={() => {
            activeRef.current = false;
            setView('stack');
          }}
          type="button"
        >
          <span>←</span>
          <span className="underline decoration-2 underline-offset-2">
            Seitenstapel
          </span>
        </button>
      }
      title="English A2: Seite überprüfen"
    >
      <AudioRecovery busy={busy} error={error} imported={1} onRetry={retry} />
      <fieldset className="flex flex-col items-start *:min-h-6">
        <legend>Test controls</legend>
        <button onClick={() => deferredRef.current?.resolve()} type="button">
          Resolve pronunciation
        </button>
        <button
          onClick={() =>
            deferredRef.current?.reject(new Error('Test rejection'))
          }
          type="button"
        >
          Reject pronunciation
        </button>
      </fieldset>
    </PageLayout>
  );
};
