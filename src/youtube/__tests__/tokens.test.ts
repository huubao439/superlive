import { getAccessToken, loadToken, saveToken, SignInRequiredError } from '../tokens';

// jest.mock calls are hoisted above the import by babel-jest.
const mockStore = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    mockStore.set(k, v);
  }),
  deleteItemAsync: jest.fn(async (k: string) => {
    mockStore.delete(k);
  }),
}));

const mockRefreshAsync = jest.fn();
jest.mock('expo-auth-session', () => ({
  refreshAsync: (...args: unknown[]) => mockRefreshAsync(...args),
  revokeAsync: jest.fn(async () => true),
  makeRedirectUri: () => 'superlive://oauthredirect',
}));

beforeEach(() => {
  mockStore.clear();
  mockRefreshAsync.mockReset();
});

const NOW = 1_800_000_000_000;

it('requires sign-in when there is no token', async () => {
  await expect(getAccessToken(NOW)).rejects.toBeInstanceOf(SignInRequiredError);
});

it('returns a fresh token without refreshing', async () => {
  await saveToken({ accessToken: 'a1', refreshToken: 'r1', expiresAt: NOW + 10 * 60_000 });
  await expect(getAccessToken(NOW)).resolves.toBe('a1');
  expect(mockRefreshAsync).not.toHaveBeenCalled();
});

it('refreshes an expiring token and keeps the refresh token', async () => {
  await saveToken({ accessToken: 'a1', refreshToken: 'r1', expiresAt: NOW + 30_000 });
  mockRefreshAsync.mockResolvedValue({ accessToken: 'a2', expiresIn: 3600 });
  await expect(getAccessToken(NOW)).resolves.toBe('a2');
  expect(mockRefreshAsync.mock.calls[0]?.[0]).toMatchObject({ refreshToken: 'r1' });
  expect(await loadToken()).toMatchObject({ accessToken: 'a2', refreshToken: 'r1' });
});

it('shares one refresh between concurrent callers', async () => {
  await saveToken({ accessToken: 'a1', refreshToken: 'r1', expiresAt: NOW });
  mockRefreshAsync.mockResolvedValue({ accessToken: 'a2', expiresIn: 3600 });
  const [x, y] = await Promise.all([getAccessToken(NOW), getAccessToken(NOW)]);
  expect([x, y]).toEqual(['a2', 'a2']);
  expect(mockRefreshAsync).toHaveBeenCalledTimes(1);
});

it('asks to sign in again when web tokens (no refresh token) expire', async () => {
  await saveToken({ accessToken: 'a1', expiresAt: NOW - 1 });
  await expect(getAccessToken(NOW)).rejects.toThrow('expired');
});

it('clears tokens when Google rejects the refresh token (7-day test-mode expiry)', async () => {
  await saveToken({ accessToken: 'a1', refreshToken: 'r1', expiresAt: NOW });
  mockRefreshAsync.mockRejectedValue(
    new Error('invalid_grant: Token has been expired or revoked.'),
  );
  await expect(getAccessToken(NOW)).rejects.toThrow('every 7 days');
  expect(await loadToken()).toBeNull();
});
