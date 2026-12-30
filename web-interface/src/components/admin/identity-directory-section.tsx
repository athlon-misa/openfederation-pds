import { Lock } from 'lucide-react';
import { Section, WhatIsThis } from '@/components/account/explain';
import {
  DIRECTORY, KIND_LABEL, NETWORK_GUIDE_URL, directoryKind, directoryName, meaningNow, moveToPublic, type IdentityDirectory,
} from '@/lib/copy/identity-directory';

/** Read-only: which directory identities are recorded in, what follows, and how to move to the public one. */
export function IdentityDirectorySection({ directory }: { directory: IdentityDirectory }) {
  const move = moveToPublic(directory);
  return (
    <Section id="settings-identity-directory" title={DIRECTORY.title} description={DIRECTORY.summary}>
      <p className="text-sm text-muted-foreground">{DIRECTORY.means}</p>
      <dl className="space-y-3 text-sm">
        <div className="sm:grid sm:grid-cols-[13rem_1fr] sm:gap-4">
          <dt className="font-medium">{DIRECTORY.registersLabel}</dt>
          <dd className="mt-0.5 sm:mt-0">
            <span className="font-mono text-xs">{directoryName(directory.registersIn)}</span>
            <span className="text-muted-foreground"> · {KIND_LABEL[directoryKind(directory.registersIn)]}</span>
          </dd>
        </div>
        <div className="sm:grid sm:grid-cols-[13rem_1fr] sm:gap-4">
          <dt className="font-medium">{DIRECTORY.readsLabel}</dt>
          <dd className="mt-0.5 sm:mt-0">
            <ol className="list-decimal space-y-1 pl-5">
              {directory.readsFrom.map((url) => (
                <li key={url}>
                  <span className="font-mono text-xs">{directoryName(url)}</span>
                  <span className="text-muted-foreground"> · {KIND_LABEL[directoryKind(url)]}</span>
                </li>
              ))}
            </ol>
          </dd>
        </div>
        <div className="sm:grid sm:grid-cols-[13rem_1fr] sm:gap-4">
          <dt className="font-medium">What it means</dt>
          <dd className="mt-0.5 space-y-2 text-muted-foreground sm:mt-0">
            {meaningNow(directory).map((line) => <p key={line}>{line}</p>)}
          </dd>
        </div>
      </dl>
      <p className="inline-flex items-start gap-1.5 text-xs text-muted-foreground">
        <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />{DIRECTORY.notHere}
      </p>
      <WhatIsThis term="directory" />

      {move && (
        <div className="space-y-4 border-t pt-4">
          <h3 className="font-semibold">Moving to the public directory</h3>
          <p className="text-sm text-muted-foreground">{move.intro}</p>
          <ol className="list-decimal space-y-3 pl-5 text-sm">
            {move.steps.map((step) => (
              <li key={step.title}>
                <span className="font-medium">{step.title}.</span>{' '}
                <span className="text-muted-foreground">{step.text}</span>
                {step.code && <code className="mt-1.5 block overflow-x-auto rounded-md bg-muted px-3 py-2 font-mono text-xs">{step.code}</code>}
              </li>
            ))}
          </ol>
          <dl className="space-y-3 text-sm">
            <div className="sm:grid sm:grid-cols-[13rem_1fr] sm:gap-4">
              <dt className="font-medium">What changes for people already here</dt>
              <dd className="mt-0.5 text-muted-foreground sm:mt-0">
                <ul className="list-disc space-y-1 pl-5">{move.effects.map((e) => <li key={e}>{e}</li>)}</ul>
              </dd>
            </div>
            <div className="sm:grid sm:grid-cols-[13rem_1fr] sm:gap-4">
              <dt className="font-medium">How to undo it</dt>
              <dd className="mt-0.5 text-muted-foreground sm:mt-0">{move.undo}</dd>
            </div>
          </dl>
          <p className="text-sm">
            <a href={NETWORK_GUIDE_URL} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:no-underline">
              The full guide: being found on the AT Protocol network
            </a>
          </p>
        </div>
      )}
    </Section>
  );
}
