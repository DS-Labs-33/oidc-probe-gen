export type ValidationResult = { valid: true } | { valid: false; message: string };

export const validators = {
  required(value: string, fieldName = 'This field'): ValidationResult {
    return value.trim().length > 0 ? { valid: true } : { valid: false, message: `${fieldName} is required.` };
  },

  email(value: string): ValidationResult {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
      ? { valid: true }
      : { valid: false, message: 'Enter a valid email address.' };
  },
};
