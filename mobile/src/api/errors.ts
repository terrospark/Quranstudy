export const GENERIC_MESSAGE = 'Something went wrong. Please try again.';
export const OFFLINE_MESSAGE = "Can't reach Jariya. Check your Wi-Fi and try again.";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, code?: string, message?: string) {
    super(message ?? GENERIC_MESSAGE);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}
