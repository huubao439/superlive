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
