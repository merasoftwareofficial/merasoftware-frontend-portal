import {
  customerReturnTarget,
  loginContinuation,
  passwordContinuation,
} from './planAuthReturn';

describe('planAuthReturn smart login redirects', () => {
  const WEBSITE = 'https://www.merasoftware.com';

  test('website normal sign-in returns to website after password reset or skip', () => {
    expect(passwordContinuation('https://www.merasoftware.com/', 'customer', WEBSITE)).toEqual({
      internal: null,
      external: 'https://www.merasoftware.com/',
    });
    expect(passwordContinuation('https://merasoftware.com/services', 'customer', WEBSITE)).toEqual({
      internal: null,
      external: 'https://merasoftware.com/services',
    });
  });

  test('website package buy sign-in preserves exact package path and query options', () => {
    const pkgUrl = 'https://www.merasoftware.com/package/6777944348f4f9146b6f3b97/customize?cycle=monthly&months=6';
    expect(passwordContinuation(pkgUrl, 'customer', WEBSITE)).toEqual({
      internal: null,
      external: pkgUrl,
    });

    const planUrl = 'https://www.merasoftware.com/plans/starter-6777944348f4f9146b6f3b97?purchase=yearly&months=12';
    expect(passwordContinuation(planUrl, 'customer', WEBSITE)).toEqual({
      internal: null,
      external: planUrl,
    });
  });

  test('loopback localhost and 127.0.0.1 match on same port', () => {
    expect(passwordContinuation('http://127.0.0.1:3000/plans/pro?months=3', 'customer', 'http://localhost:3000')).toEqual({
      internal: null,
      external: 'http://127.0.0.1:3000/plans/pro?months=3',
    });
    expect(passwordContinuation('http://127.0.0.1:4000/', 'customer', 'http://localhost:3000')).toEqual({
      internal: null,
      external: null,
    });
  });

  test('direct portal sign-in falls back to portal home after password reset or skip', () => {
    expect(loginContinuation({
      role: 'customer',
      mustResetPassword: true,
      returnTo: null,
      home: '/dashboard',
    })).toBe('/set-new-password');

    expect(passwordContinuation(null, 'customer', WEBSITE)).toEqual({
      internal: null,
      external: null,
    });
  });

  test('rejects untrusted external origins and credentials in URLs', () => {
    expect(passwordContinuation('https://evil.com/phish', 'customer', WEBSITE)).toEqual({
      internal: null,
      external: null,
    });
    expect(passwordContinuation('https://user:pass@www.merasoftware.com/', 'customer', WEBSITE)).toEqual({
      internal: null,
      external: null,
    });
    expect(customerReturnTarget('https://evil.com')).toBeNull();
    expect(customerReturnTarget('//evil.com')).toBeNull();
  });
});
