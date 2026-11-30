import { dashboardUrl, invitationEmail } from './invitation-email';

describe('invitationEmail', () => {
  const data = {
    id: 'inv-1',
    email: 'sam@example.com',
    role: 'recruiter',
    organization: { name: 'Acme' },
    inviter: { user: { name: 'Ada', email: 'ada@acme.test' } },
  };

  it('links to the dashboard accept page and names the role and inviter', () => {
    const message = invitationEmail(data, 'https://app.example.com');
    expect(message.to).toBe('sam@example.com');
    expect(message.subject).toBe('Ada invited you to Acme on Intervue AI');
    expect(message.text).toContain(
      'https://app.example.com/accept-invitation/inv-1',
    );
    expect(message.text).toContain('as a recruiter');
  });

  it('falls back to the inviter email when they have no name', () => {
    const message = invitationEmail(
      { ...data, inviter: { user: { name: '', email: 'ada@acme.test' } } },
      'http://x',
    );
    expect(message.subject.startsWith('ada@acme.test invited you')).toBe(true);
  });

  it('reads the dashboard URL from the environment without a trailing slash', () => {
    expect(
      dashboardUrl({ RECRUITER_DASHBOARD_URL: 'https://app.example.com/' }),
    ).toBe('https://app.example.com');
    expect(dashboardUrl({})).toBe('http://localhost:3002');
  });
});
