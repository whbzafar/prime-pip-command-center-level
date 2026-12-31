import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { forgetOldStudentList } from '../../src/utils/localAuthStore';

const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) && !/\.test\./.test(e.name) ? [path.join(dir, e.name)] : []));
describe('student accounts live only on the server', () => {
  it('no program file knows the open list any more, and none carries a student with a password', () => {
    for (const f of [...files('src'), ...files('server'), 'server.ts']) { const s = fs.readFileSync(f, 'utf8'); expect(s.includes('primepipfx_students_' + 'v1'), f).toBe(false); expect(s.includes('primepipfx_admin_' + 'config'), f).toBe(false); expect(/originalPassword:\s*'/.test(s), f).toBe(false); }
  });
  it('clears the copies earlier versions left on a device, and nothing else', () => { const removeItem = vi.fn(); forgetOldStudentList({ removeItem }); expect(removeItem.mock.calls.map((c) => c[0])).toEqual(['primepipfx_registered_students', 'primepipfx_admin_master_password']); expect(() => forgetOldStudentList({ removeItem: () => { throw new Error('blocked'); } })).not.toThrow(); expect(() => forgetOldStudentList(null)).not.toThrow(); });
});
