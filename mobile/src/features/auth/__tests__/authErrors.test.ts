import { authErrorMessage, isEmailNotConfirmed, isValidEmail, normaliseEmail, OTP_LENGTH } from '../authErrors';

describe('isValidEmail', () => {
  it.each(['a@b.co', 'first.last+tag@sub.example.org', 'x_y@alameenfoundation.org'])('accepts %s', (email) => {
    expect(isValidEmail(email)).toBe(true);
  });
  it.each(['', 'plain', 'a@b', 'a@b.', '@b.co', 'a b@c.co', 'a@@b.co'])('rejects "%s"', (email) => {
    expect(isValidEmail(email)).toBe(false);
  });
});

describe('normaliseEmail', () => {
  it('trims and lower-cases, because the address is case-insensitive and the code is keyed on it', () => {
    expect(normaliseEmail('  Jane.Doe@Example.COM ')).toBe('jane.doe@example.com');
  });
});

describe('OTP_LENGTH', () => {
  it('is six digits', () => expect(OTP_LENGTH).toBe(6));
});

describe('isEmailNotConfirmed', () => {
  it('matches the error code and the legacy message', () => {
    expect(isEmailNotConfirmed({ code: 'email_not_confirmed', message: 'x' })).toBe(true);
    expect(isEmailNotConfirmed({ message: 'Email not confirmed' })).toBe(true);
    expect(isEmailNotConfirmed({ message: 'Invalid login credentials' })).toBe(false);
  });
});

describe('authErrorMessage', () => {
  it('explains an expired or wrong code and what to do next', () => {
    expect(authErrorMessage({ code: 'otp_expired', message: 'Token has expired or is invalid' })).toMatch(/wrong or has expired.*new code/i);
    expect(authErrorMessage({ message: 'Token has expired or is invalid' })).toMatch(/wrong or has expired/i);
  });
  it('tells the user when an email was sent too recently', () => {
    expect(authErrorMessage({ code: 'over_email_send_rate_limit', message: 'x', status: 429 })).toMatch(/too many|wait/i);
    expect(authErrorMessage({ message: 'email rate limit exceeded', status: 429 })).toMatch(/too many|wait/i);
  });
  it('explains a weak password', () => {
    expect(authErrorMessage({ code: 'weak_password', message: 'x' })).toMatch(/password/i);
  });
  it('maps an existing account to a sign-in hint', () => {
    expect(authErrorMessage({ code: 'user_already_exists', message: 'x' })).toMatch(/already.*sign in/i);
  });
  it('maps an email the mail server refused', () => {
    expect(authErrorMessage({ code: 'email_address_invalid', message: 'x' })).toMatch(/email address/i);
  });
  it('falls back to the server message', () => {
    expect(authErrorMessage({ message: 'Invalid login credentials' })).toBe('Invalid login credentials');
    expect(authErrorMessage({})).toMatch(/something went wrong/i);
  });
});
