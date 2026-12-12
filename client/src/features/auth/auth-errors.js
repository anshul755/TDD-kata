export function friendlyAuthError(error) {
  switch (error?.code) {
    case 'EMAIL_TAKEN':
      return 'An account with this email already has an account. Try logging in instead.';
    case 'INVALID_CREDENTIALS':
      return 'The email or password is incorrect. Please try again.';
    case 'VALIDATION_ERROR': {
      const detail = Array.isArray(error.details)
        ? error.details.map((item) => item.message || item).join(' ')
        : error.details;
      return typeof detail === 'string' && detail ? detail : 'Check the details and try again.';
    }
    default:
      return error?.message || 'Something went wrong. Please try again.';
  }
}
