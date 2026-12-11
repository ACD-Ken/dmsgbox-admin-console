import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { runInNewContext } from 'node:vm';

const read = (name) => readFile(new URL(`../${name}`, import.meta.url), 'utf8');
const sessionScript = await read('admin-session.js');
const execFileAsync = promisify(execFile);

function sessionContext({
    session = {},
    user = { email: 'admin@example.invalid', email_confirmed_at: 'verified' },
    role = 'admin',
    currentLevel = 'aal2',
    nextLevel = 'aal2',
} = {}) {
    const calls = [];
    const client = {
        auth: {
            async getSession() {
                calls.push('session');
                return { data: { session } };
            },
            async getUser() {
                calls.push('identity');
                return { data: { user } };
            },
            mfa: {
                async getAuthenticatorAssuranceLevel() {
                    calls.push('mfa');
                    return { data: { currentLevel, nextLevel } };
                },
            },
        },
        from(table) {
            assert.equal(table, 'admin_console_users');
            return {
                select(column) {
                    assert.equal(column, 'role');
                    return {
                        eq(field, value) {
                            assert.equal(field, 'email');
                            assert.equal(value, user.email);
                            return {
                                async maybeSingle() {
                                    calls.push('role');
                                    return { data: { role } };
                                },
                            };
                        },
                    };
                },
            };
        },
    };
    const window = { supabase: { createClient: () => client } };

    runInNewContext(sessionScript, { window }, { filename: 'admin-session.js' });
    return { ...window.dmsgboxAdmin, calls };
}

test('anonymous and unverified sessions stop before the administrator roster', async () => {
    const anonymous = sessionContext({ session: null });
    assert.equal((await anonymous.checkAdminSession()).state, 'signed-out');
    assert.deepEqual(anonymous.calls, ['session']);

    const unverified = sessionContext({ user: null });
    assert.equal((await unverified.checkAdminSession()).state, 'signed-out');
    assert.deepEqual(unverified.calls, ['session', 'identity']);

    const unconfirmed = sessionContext({ user: { email: 'admin@example.invalid' } });
    assert.equal((await unconfirmed.checkAdminSession()).state, 'forbidden');
    assert.deepEqual(unconfirmed.calls, ['session', 'identity']);
});

test('administrator access requires both the roster and an active verified MFA factor', async () => {
    const ordinaryUser = sessionContext({ role: 'member' });
    assert.equal((await ordinaryUser.checkAdminSession()).state, 'forbidden');
    assert.deepEqual(ordinaryUser.calls, ['session', 'identity', 'role']);

    const passwordOnly = sessionContext({ currentLevel: 'aal1' });
    assert.equal((await passwordOnly.checkAdminSession()).state, 'mfa');

    const missingFactor = sessionContext({ nextLevel: 'aal1' });
    assert.equal((await missingFactor.checkAdminSession()).state, 'mfa');

    const verifiedAdmin = sessionContext();
    assert.equal((await verifiedAdmin.checkAdminSession()).state, 'ready');
    assert.deepEqual(verifiedAdmin.calls, ['session', 'identity', 'role', 'mfa']);
    assert.equal(verifiedAdmin.signInUrl('approvals'), '/site/DMB/admin-login.html?console=approvals');
    assert.equal(verifiedAdmin.signInUrl('devices'), '/site/DMB/admin-login.html?console=devices');
});

test('the Pages artifact contains only publishable Supabase keys and uses shared admin sign-in', async (t) => {
    const temporary = await mkdtemp(join(tmpdir(), 'dmsgbox-pages-security-'));
    t.after(() => rm(temporary, { recursive: true, force: true }));
    const artifact = join(temporary, 'dist');
    const build = fileURLToPath(new URL('../scripts/build-pages.mjs', import.meta.url));
    await execFileAsync(process.execPath, [build, artifact]);
    for (const page of await readdir(artifact)) {
        const source = await readFile(join(artifact, page), 'utf8');
        const privateCredential = /\bsb_secret_[A-Za-z0-9_-]+|-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----|\bpostgres(?:ql)?:\/\/[^\s:@/]+:[^\s@/]+@/;
        assert.equal(privateCredential.test(source), false, `Private credential format found in ${page}`);
        assert.equal(/\bsignInWithPassword\s*\(/.test(source), false, `Public password sign-in found in ${page}`);
        for (const [jwt] of source.matchAll(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g)) {
            const payload = Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8');
            assert.equal(JSON.parse(payload).role === 'anon', true, `Non-public bearer credential found in ${page}`);
        }
    }
});
