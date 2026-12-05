import type { ReactNode } from 'react';
import { Button } from '../shared/ui/button';

type HomeShellProps = {
  readonly user: { readonly name: string } | null;
  // The sign-in controls shown to someone who is not signed in.
  readonly signIn: ReactNode;
  // Links beside the signed-in name, such as the person's passkeys.
  readonly accountLinks: ReactNode;
  readonly onSignOut: () => void;
  readonly children: ReactNode;
};

export const HomeShell = ({
  user,
  signIn,
  accountLinks,
  onSignOut,
  children,
}: HomeShellProps) =>
  user === null ? (
    <main className="page-column flex flex-col pt-8 pb-16 sm:pt-[max(2.5rem,9svh)]">
      {signIn}
    </main>
  ) : (
    <main className="flex flex-col">
      {children}
      <div className="page-column">
        <div className="mt-8 flex flex-wrap items-center justify-between gap-x-5 border-border border-t py-2 text-muted-foreground text-sm">
          <p>Angemeldet als {user.name}</p>
          <div className="flex flex-wrap items-center gap-x-5">
            {accountLinks}
            <Button onClick={onSignOut} variant="quiet-muted">
              Abmelden
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
