import crypto from 'crypto';

export const cryptoUtils = {
  /**
   * Generates a v4 random UUID
   */
  generateUUID: (): string => {
    return crypto.randomUUID();
  },

  /**
   * Generates a 6-digit numeric OTP code
   */
  generateOTP: (): string => {
    return Math.floor(100000 + Math.random() * 900000).toString();
  },

  /**
   * Generates a random secure hex token string
   */
  generateRandomToken: (bytes = 40): string => {
    return crypto.randomBytes(bytes).toString('hex');
  },
};
