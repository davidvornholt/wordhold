import { Button } from '../../../shared/ui/button';

type ExtractionRecoveryProps = {
  readonly message: string;
  readonly disabled: boolean;
  readonly retrying: boolean;
  // Reading again is the screen's key where nothing else can be done, and a
  // link where the entries can also be written down by hand.
  readonly beside?: boolean;
  readonly onRetry: () => void;
};

export const ExtractionRecovery = ({
  message,
  disabled,
  retrying,
  beside = false,
  onRetry,
}: ExtractionRecoveryProps) => (
  <div aria-busy={retrying} className="flex flex-col items-start gap-3">
    <p className="max-w-[44em] text-muted-foreground">{message}</p>
    <Button
      disabled={disabled}
      enter={!beside}
      onClick={onRetry}
      variant={beside ? 'quiet' : 'primary'}
    >
      {retrying ? 'Wird gelesen …' : 'Erneut auslesen'}
    </Button>
  </div>
);
