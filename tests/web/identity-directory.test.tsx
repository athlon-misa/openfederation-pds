/** @vitest-environment happy-dom */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IdentityDirectorySection } from '../../web-interface/src/components/admin/identity-directory-section';
import { directoryKind, directoryName, meaningNow, moveToPublic } from '../../web-interface/src/lib/copy/identity-directory';

vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));

const PUBLIC = 'https://plc.directory';
const OF = 'https://plc.openfederation.net';
const OWN = 'https://plc.example.org';

describe('which directory it is', () => {
  it('tells the public, OpenFederation, local and self-run directories apart', () => {
    expect(directoryKind(PUBLIC)).toBe('public');
    expect(directoryKind('https://plc.directory/')).toBe('public');
    expect(directoryKind(OF)).toBe('openfederation');
    expect(directoryKind('http://localhost:2582')).toBe('local');
    expect(directoryKind('http://127.0.0.1:2582')).toBe('local');
    expect(directoryKind(OWN)).toBe('own');
    // A look-alike host is somebody's own directory, not the public one.
    expect(directoryKind('https://plc.directory.example.org')).toBe('own');
    expect(directoryKind('not a url')).toBe('own');
  });

  it('names a directory by its address', () => {
    expect(directoryName('http://localhost:2582/')).toBe('localhost:2582');
    expect(directoryName(OWN)).toBe('plc.example.org');
  });
});

describe('what it means', () => {
  it('a directory other than the public one: the wider network does not find people yet', () => {
    for (const registersIn of [OF, OWN]) {
      const text = meaningNow({ registersIn, readsFrom: [registersIn, PUBLIC] }).join(' ');
      expect(text).toContain('look only in plc.directory');
      expect(text).not.toContain('cannot recognise accounts from Bluesky');
    }
    expect(meaningNow({ registersIn: OWN, readsFrom: [OWN, PUBLIC] })[0]).toContain('plc.example.org');
  });

  it('warns when plc.directory is not read at all', () => {
    expect(meaningNow({ registersIn: OWN, readsFrom: [OWN] }).join(' ')).toContain('cannot recognise accounts from Bluesky');
  });

  it('the public directory: found by the network, public and permanent', () => {
    const text = meaningNow({ registersIn: PUBLIC, readsFrom: [PUBLIC] }).join(' ');
    expect(text).toContain('Bluesky and other apps can find');
    expect(text).toContain('never deleted');
  });
});

describe('moving to the public directory', () => {
  it('is offered with this server\'s own directory in the commands, copy before switch', () => {
    const move = moveToPublic({ registersIn: `${OWN}/`, readsFrom: [OWN, PUBLIC] })!;
    expect(move.steps.map((s) => s.code)).toEqual([
      'node plc-server/mirror.js --source https://plc.example.org',
      'node plc-server/mirror.js --source https://plc.example.org --apply',
      'PLC_DIRECTORY_URL=https://plc.directory',
    ]);
    expect(move.effects.join(' ')).toContain('pen names');
    expect(move.undo).toContain('never deleted');
  });

  it('is not offered once the server registers there', () => {
    expect(moveToPublic({ registersIn: PUBLIC, readsFrom: [PUBLIC] })).toBeNull();
  });
});

describe('the section on Admin, Server settings', () => {
  let root: Root;
  let host: HTMLDivElement;
  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
  });
  afterEach(async () => { await act(async () => root.unmount()); host.remove(); });

  it('shows where identities are recorded and read, what it means, and how to move', async () => {
    await act(async () => root.render(<IdentityDirectorySection directory={{ registersIn: OWN, readsFrom: [OWN, PUBLIC] }} />));
    expect(host.querySelector('h2')?.textContent).toBe('Identity directory');
    expect([...host.querySelectorAll('ol li')].slice(0, 2).map((li) => li.textContent)).toEqual([
      'plc.example.org · a directory someone runs themselves',
      'plc.directory · the public directory of the AT Protocol network',
    ]);
    expect(host.textContent).toContain('cannot be changed on this page');
    expect(host.querySelector('h3')?.textContent).toBe('Moving to the public directory');
    expect(host.textContent).toContain('How to undo it');
    expect(host.querySelectorAll('code').length).toBe(3);
  });

  it('leaves the move out when the public directory is already in use', async () => {
    await act(async () => root.render(<IdentityDirectorySection directory={{ registersIn: PUBLIC, readsFrom: [PUBLIC] }} />));
    expect(host.querySelector('h3')).toBeNull();
    expect(host.textContent).toContain('public and permanent');
  });
});
