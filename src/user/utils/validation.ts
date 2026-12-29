const EMAIL_REGEX =
  /^[A-Za-z0-9](?:[A-Za-z0-9._%+-]*[A-Za-z0-9])?@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;

export const ALLOWED_EMAIL_DOMAINS = ['liminalityglobal.com', 'powersonic.net', 'gmail.com'] as const;

export function validateEmailFormat(rawEmail: string): string | null {
  const email = rawEmail.trim();
  if (!email) {
    return 'Please enter your email address.';
  }
  if (email.includes('..') || !EMAIL_REGEX.test(email)) {
    return 'Please enter a valid email address.';
  }
  return null;
}

export function validateEmail(rawEmail: string): string | null {
  const email = rawEmail.trim();
  if (!email) {
    return 'Please enter your company email.';
  }
  if (email.includes('..') || !EMAIL_REGEX.test(email)) {
    return 'Please enter a valid email address (e.g., name@liminalityglobal.com).';
  }
  const domain = email.split('@')[1]?.toLowerCase() ?? '';
  if (!ALLOWED_EMAIL_DOMAINS.includes(domain as (typeof ALLOWED_EMAIL_DOMAINS)[number])) {
    return 'Only @liminalityglobal.com or @powersonic.net emails are accepted.';
  }
  return null;
}

export function isValidEmail(rawEmail: string): boolean {
  return validateEmail(rawEmail) === null;
}

export function validateUsername(rawUsername: string): string | null {
  const username = rawUsername.trim();
  if (!username) {
    return 'Please enter a username.';
  }
  if (username.length > 100) {
    return 'Username must be 100 characters or fewer.';
  }
  return null;
}

export function validateRegistrationPassword(password: string): string | null {
  return validateStrongPassword(password, 'Password');
}

export function validateLoginPassword(password: string): string | null {
  if (!password) {
    return 'Please enter your password.';
  }
  return null;
}

export function validateResetCode(rawCode: string): string | null {
  const code = rawCode.trim();
  if (!code) {
    return 'Please enter the 6-digit verification code.';
  }
  if (!/^\d{6}$/.test(code)) {
    return 'Verification code must be exactly 6 digits.';
  }
  return null;
}

export interface PasswordCriteria {
  minLength: boolean;
  maxLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
}

export function getPasswordCriteria(password: string): PasswordCriteria {
  return {
    minLength: password.length >= 8,
    maxLength: password.length <= 128,
    hasUppercase: /[A-Z]/.test(password),
    hasLowercase: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password),
  };
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3;
  hint: string;
  barColor: string;
}

function formatMissingList(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

export function getPasswordStrength(password: string): PasswordStrength {
  if (!password) {
    return {
      score: 0,
      hint: 'Use at least 8 characters, a number, a symbol, and mixed-case letters.',
      barColor: 'bg-light-surface-container-high',
    };
  }

  const criteria = getPasswordCriteria(password);

  if (!criteria.maxLength) {
    return {
      score: 1,
      hint: 'Too long — use 128 characters or fewer',
      barColor: 'bg-light-error',
    };
  }

  const missing: string[] = [];
  if (!criteria.minLength) missing.push('8+ characters');
  if (!criteria.hasUppercase) missing.push('uppercase');
  if (!criteria.hasLowercase) missing.push('lowercase');
  if (!criteria.hasNumber) missing.push('number');
  if (!criteria.hasSpecial) missing.push('special character');

  if (missing.length === 0) {
    return {
      score: 3,
      hint: 'Strong password',
      barColor: 'bg-success',
    };
  }

  const formatted = formatMissingList(missing);
  const capitalized = formatted.charAt(0).toUpperCase() + formatted.slice(1);

  if (!criteria.minLength) {
    return {
      score: 1,
      hint:
        missing.length === 1
          ? 'Weak — at least 8 characters required'
          : `Weak — ${formatted} missing`,
      barColor: 'bg-light-error',
    };
  }

  return {
    score: 2,
    hint: missing.length === 1 ? `${capitalized} is missing` : `${capitalized} missing`,
    barColor: 'bg-warning',
  };
}

function validateStrongPassword(password: string, fieldLabel: string): string | null {
  if (!password) {
    return fieldLabel === 'New password'
      ? 'Please enter a new password.'
      : 'Please enter your password.';
  }
  const criteria = getPasswordCriteria(password);
  if (!criteria.minLength) {
    return `${fieldLabel} must be at least 8 characters.`;
  }
  if (!criteria.maxLength) {
    return `${fieldLabel} must be 128 characters or fewer.`;
  }
  if (!criteria.hasUppercase) {
    return `${fieldLabel} must include at least one uppercase letter.`;
  }
  if (!criteria.hasLowercase) {
    return `${fieldLabel} must include at least one lowercase letter.`;
  }
  if (!criteria.hasNumber) {
    return `${fieldLabel} must include at least one number.`;
  }
  if (!criteria.hasSpecial) {
    return `${fieldLabel} must include at least one special character.`;
  }
  return null;
}

export function validateNewPassword(password: string): string | null {
  return validateStrongPassword(password, 'New password');
}

export function validateConfirmPassword(password: string, confirmPassword: string): string | null {
  if (!confirmPassword) {
    return 'Please confirm your new password.';
  }
  if (confirmPassword !== password) {
    return 'Passwords do not match.';
  }
  return null;
}
