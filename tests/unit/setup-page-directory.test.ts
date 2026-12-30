import { describe, it, expect } from 'vitest';
import { renderSetupPage } from '../../src/setup/page.js';

describe('setup wizard: the identity directory is explained, not hidden', () => {
  const html = renderSetupPage();
  const start = html.indexOf('id="plc-details"');
  const block = html.slice(start, html.indexOf('</fieldset>', start));

  it('is a visible choice with both directories', () => {
    expect(start).toBeGreaterThan(-1);
    expect(html).not.toContain('most people leave this alone');
    expect(html).not.toContain('<details class="field" id="plc-details"');
    expect(block).toContain('name="plcChoice" value="default" checked');
    expect(block).toContain('name="plcChoice" value="own"');
    expect(block).toContain('id="plcUrl"');
  });

  it('says what a directory is, what the choice affects and that moving comes later', () => {
    expect(block).toContain('which keys control it and which server hosts it');
    expect(block).toContain('look only in the public directory, <code>plc.directory</code>');
    expect(block).toContain('public and permanent');
    expect(block).toContain('never deleted');
    expect(block).toContain('Admin, Server settings, Identity directory');
  });
});
