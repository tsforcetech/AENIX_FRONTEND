import { actorTypeFor, principalFromMe } from './session';
import type { MeResponse } from './identity-api';

const me = (over: Partial<MeResponse> = {}): MeResponse => ({
  id: 'u1',
  userName: 'jdoe',
  email: 'j@example.com',
  firstName: 'Jane',
  lastName: 'Doe',
  userCategory: 'Internal',
  isActive: true,
  twoFactorEnabled: true,
  roles: ['Finance'],
  permissions: ['master.reference.view'],
  scopes: [{ scopeType: 'Company', scopeValue: 'DEFAULT', isAllowed: true }],
  ...over,
});

describe('session mapping from GET /me', () => {
  it('maps the source user categories and denies unknown or System accounts', () => {
    expect(actorTypeFor('Internal')).toBe('staff');
    expect(actorTypeFor('CustomerPortal')).toBe('customer');
    expect(actorTypeFor('vendorportal')).toBe('vendor');
    expect(actorTypeFor('System')).toBeUndefined();
    expect(actorTypeFor('Unknown')).toBeUndefined();
  });

  it('builds the principal from server data only', () => {
    expect(principalFromMe(me())).toMatchObject({
      userId: 'u1',
      displayName: 'Jane Doe',
      role: 'Finance',
      actorType: 'staff',
      permissions: ['master.reference.view'],
      prototype: false,
    });
    expect(principalFromMe(me({ firstName: '', lastName: '' }))?.displayName).toBe('jdoe');
  });

  it('gives no principal to inactive or System users', () => {
    expect(principalFromMe(me({ isActive: false }))).toBeUndefined();
    expect(principalFromMe(me({ userCategory: 'System' }))).toBeUndefined();
  });
});
