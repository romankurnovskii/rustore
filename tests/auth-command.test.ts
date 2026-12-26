/**
 * Тесты для команд авторизации
 */

import {describe, it, expect, beforeEach, afterEach} from '@jest/globals';
import {existsSync, unlinkSync, mkdtempSync, rmSync, utimesSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {logoutCommand, whoamiCommand} from '../src/commands/auth.js';
import {loadConfig, saveConfig} from '../src/config.js';

const TEST_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'rustore-auth-command-test-'));
const TEST_CONFIG_FILE = join(TEST_CONFIG_DIR, 'config.json');

process.env.RUSTORE_CONFIG_DIR = TEST_CONFIG_DIR;

describe('Auth commands', () => {
  let logSpy: jest.SpyInstance;

  beforeEach(() => {
    if (existsSync(TEST_CONFIG_FILE)) {
      unlinkSync(TEST_CONFIG_FILE);
    }
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
  });

  afterAll(() => {
    if (existsSync(TEST_CONFIG_FILE)) {
      unlinkSync(TEST_CONFIG_FILE);
    }
    if (existsSync(TEST_CONFIG_DIR)) {
      rmSync(TEST_CONFIG_DIR, {recursive: true});
    }
    delete process.env.RUSTORE_CONFIG_DIR;
  });

  it('whoami показывает время изменения и срок действия токена', () => {
    const tokenUpdatedAt = Date.now() - 60_000;
    const tokenExpiresAt = Date.now() + 600_000;
    saveConfig({
      keyId: '123',
      token: 'test-token',
      tokenUpdatedAt,
      tokenExpiresAt,
    });

    whoamiCommand();

    const output = logSpy.mock.calls.map(call => call[0]).join('\n');
    expect(output).toContain(
      `Токен изменён: ${new Date(tokenUpdatedAt).toLocaleString('ru-RU')}`,
    );
    expect(output).toContain(
      `Срок действия токена: ${new Date(tokenExpiresAt).toLocaleString('ru-RU')} (действителен)`,
    );
  });

  it('whoami помечает истёкший токен', () => {
    saveConfig({
      keyId: '123',
      token: 'test-token',
      tokenUpdatedAt: Date.now() - 1_000_000,
      tokenExpiresAt: Date.now() - 1_000,
    });

    whoamiCommand();

    const output = logSpy.mock.calls.map(call => call[0]).join('\n');
    expect(output).toContain('(истёк)');
  });

  it('whoami берёт время изменения из mtime для старого конфига', () => {
    saveConfig({
      keyId: '123',
      token: 'test-token',
      tokenExpiresAt: Date.now() + 600_000,
    });
    const modifiedAt = new Date('2026-01-02T03:04:05.000Z');
    utimesSync(TEST_CONFIG_FILE, modifiedAt, modifiedAt);

    whoamiCommand();

    const output = logSpy.mock.calls.map(call => call[0]).join('\n');
    expect(output).toContain(`Токен изменён: ${modifiedAt.toLocaleString('ru-RU')}`);
  });

  it('logout удаляет токен и связанные метки времени', () => {
    saveConfig({
      keyId: '123',
      token: 'test-token',
      tokenUpdatedAt: Date.now(),
      tokenExpiresAt: Date.now() + 600_000,
    });

    logoutCommand();

    const config = loadConfig();
    expect(config.token).toBeUndefined();
    expect(config.tokenUpdatedAt).toBeUndefined();
    expect(config.tokenExpiresAt).toBeUndefined();
    expect(config.keyId).toBe('123');
  });
});
