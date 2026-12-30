/**
 * The words of Admin, Server settings, Identity directory: which directory
 * this server registers identities in, what follows from that, and what
 * moving to the public directory means.
 *
 * Accuracy is checked against src/identity/plc-directories.ts (where
 * identities are written and read), plc-server/mirror.js (copying) and
 * docs/ATPROTO-NETWORK.md. When the behaviour changes, change the words here.
 */

export const PUBLIC_DIRECTORY = 'https://plc.directory';
export const NETWORK_GUIDE_URL = 'https://github.com/athlon-misa/openfederation-pds/blob/main/docs/ATPROTO-NETWORK.md';

export interface IdentityDirectory {
  /** Where new identities are registered (PLC_DIRECTORY_URL). */
  registersIn: string;
  /** Where identities are looked up, in order (PLC_RESOLVER_URLS). */
  readsFrom: string[];
}

/**
 * public: plc.directory, read by the whole AT Protocol network.
 * openfederation: the OpenFederation project's directory.
 * local: on this machine (development).
 * own: any other, run by whoever installed it.
 */
export type DirectoryKind = 'public' | 'openfederation' | 'local' | 'own';

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
}

/** The address as people recognise it: no scheme, no trailing slash. */
export function directoryName(url: string): string {
  try {
    const u = new URL(url);
    return `${u.host}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return url;
  }
}

export function directoryKind(url: string): DirectoryKind {
  const host = hostOf(url);
  if (host === 'plc.directory') return 'public';
  if (host === 'plc.openfederation.net') return 'openfederation';
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1') return 'local';
  return 'own';
}

export const DIRECTORY = {
  title: 'Identity directory',
  summary: 'The public list this server records every new identity in, and the lists it looks other identities up in.',
  means: 'Every account, pen name and community gets a permanent ID. A directory is the public list that says, for each ID, which keys control it and which server hosts it. This server writes each new ID to one directory, and looks IDs up in the directories below, in that order.',
  notHere: 'This is set where the server is hosted (PLC_DIRECTORY_URL and PLC_RESOLVER_URLS) and read when the server starts, so it cannot be changed on this page.',
  registersLabel: 'New identities are recorded in',
  readsLabel: 'Identities are looked up in',
} as const;

export const KIND_LABEL: Record<DirectoryKind, string> = {
  public: 'the public directory of the AT Protocol network',
  openfederation: 'the OpenFederation project\'s directory',
  local: 'a directory on this machine',
  own: 'a directory someone runs themselves',
};

const NOT_FOUND_ELSEWHERE = 'Bluesky and most other apps look only in plc.directory, so they find a person or community from here only once its identity has been copied there.';

/** What using this directory means, today. */
export function meaningNow(dir: IdentityDirectory): string[] {
  const kind = directoryKind(dir.registersIn);
  const name = directoryName(dir.registersIn);
  const lines: string[] = [];
  if (kind === 'public') {
    lines.push('New identities go straight into plc.directory, the directory the whole AT Protocol network reads. Bluesky and other apps can find the people and communities on this server.');
    lines.push('Every entry there is public and permanent, with its full history of changes. An identity can be retired there, never deleted.');
  } else if (kind === 'openfederation') {
    lines.push('New identities go into the OpenFederation project\'s directory. This server finds them, and so do other servers that read that directory.');
    lines.push(NOT_FOUND_ELSEWHERE);
  } else if (kind === 'local') {
    lines.push('New identities go into a directory on this machine. That suits development and testing: nobody outside this machine can find them.');
  } else {
    lines.push(`New identities go into the directory at ${name}, which whoever runs it controls. This server finds them, and so does any server set up to read that directory.`);
    lines.push(NOT_FOUND_ELSEWHERE);
  }
  if (kind !== 'public' && !dir.readsFrom.some((u) => directoryKind(u) === 'public')) {
    lines.push('This server does not look in plc.directory, so it cannot recognise accounts from Bluesky or most other servers: those people cannot sign in here or be checked by this server.');
  }
  return lines;
}

export interface MoveStep {
  title: string;
  text: string;
  /** A command or setting to copy, when the step has one. */
  code?: string;
}

/** Moving to the public directory; null when this server already registers there. */
export function moveToPublic(dir: IdentityDirectory): { intro: string; steps: MoveStep[]; effects: string[]; undo: string } | null {
  if (directoryKind(dir.registersIn) === 'public') return null;
  const source = dir.registersIn.replace(/\/+$/, '');
  return {
    intro: 'A common path is to install and test with your own directory, then move to the public one when you are ready for the rest of the network to find this server. It is your decision, and it is done where the server is hosted, in this order.',
    steps: [
      {
        title: 'See what would be copied',
        text: 'From a copy of the server\'s code, list the identities in your directory that plc.directory does not have yet. Nothing is sent.',
        code: `node plc-server/mirror.js --source ${source}`,
      },
      {
        title: 'Copy the identities you already have',
        text: 'Run it again with --apply. To copy only some, list them in a file and add --only-dids-file. If you run the directory yourself, setting PLC_MIRROR_TARGETS=https://plc.directory on it keeps copying new identities as they are made.',
        code: `node plc-server/mirror.js --source ${source} --apply`,
      },
      {
        title: 'Record new identities in the public directory',
        text: 'Set this where the server is hosted and restart it. Do it after the copy: this server then looks identities up in plc.directory, and no longer finds one that was not copied (unless the old directory stays listed in PLC_RESOLVER_URLS).',
        code: 'PLC_DIRECTORY_URL=https://plc.directory',
      },
    ],
    effects: [
      'Everyone\'s ID, handle, posts and sign-in stay the same. What changes is who can find them: the whole network, Bluesky included.',
      'Each identity copied or created there is public for good, with its full history of changes: its handle, the server that hosts it and its public keys.',
      'That includes pen names. The directory shows that a pen name exists and where it is hosted, not who is behind it.',
      'Identities made while testing do not have to go: copy only the ones you choose.',
    ],
    undo: 'What is in plc.directory stays there: an identity can be retired, never deleted. You can point this server at another directory again for new identities, but that does not remove anything already recorded.',
  };
}
