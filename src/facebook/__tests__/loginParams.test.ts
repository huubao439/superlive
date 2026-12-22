import { createFacebookApi } from '../api';
import { FACEBOOK_SCOPES, facebookLoginParams } from '../config';

describe('Facebook login dialog parameters', () => {
  const saved = process.env.EXPO_PUBLIC_FACEBOOK_CONFIG_ID;
  afterEach(() => {
    if (saved === undefined) delete process.env.EXPO_PUBLIC_FACEBOOK_CONFIG_ID;
    else process.env.EXPO_PUBLIC_FACEBOOK_CONFIG_ID = saved;
  });

  it('asks for the scopes when there is no Login for Business configuration', () => {
    delete process.env.EXPO_PUBLIC_FACEBOOK_CONFIG_ID;
    expect(facebookLoginParams()).toEqual({ scopes: FACEBOOK_SCOPES, extraParams: {} });
  });

  it('sends config_id and no scope list when a configuration is set', () => {
    process.env.EXPO_PUBLIC_FACEBOOK_CONFIG_ID = ' 123456789 ';
    expect(facebookLoginParams()).toEqual({ scopes: [], extraParams: { config_id: '123456789' } });
  });
});

describe('Facebook Pages list', () => {
  it('follows the paging cursors so every Page is listed', async () => {
    const seen: (string | null)[] = [];
    const fetchImpl = (async (url: string) => {
      const after = new URL(url).searchParams.get('after');
      seen.push(after);
      const page = (id: string) => ({ id, name: `Page ${id}`, access_token: `tok-${id}` });
      const body = after
        ? { data: [page('3')] }
        : { data: [page('1'), page('2')], paging: { cursors: { after: 'C1' }, next: 'https://x' } };
      return new Response(JSON.stringify(body), { status: 200 });
    }) as unknown as typeof fetch;
    const api = createFacebookApi(async () => 'user-token', fetchImpl);
    const pages = await api.getPages();
    expect(pages.map((p) => p.id)).toEqual(['1', '2', '3']);
    expect(seen).toEqual([null, 'C1']);
  });
});
