/**
 * Format verification code as XXX-XXX-XXXX for better readability
 * @param {string|number} code - The verification code to format
 * @returns {string} Formatted verification code
 */
export const formatVerificationCode = (code) => {
  if (!code) return 'No Code';
  const codeStr = code.toString();
  if (codeStr.length !== 10) return codeStr;
  return `${codeStr.slice(0,3)}-${codeStr.slice(3,6)}-${codeStr.slice(6,10)}`;
};

/**
 * Remove formatting from verification code (for database storage or comparison)
 * @param {string} formattedCode - The formatted verification code
 * @returns {string} Raw verification code without dashes
 */
export const unformatVerificationCode = (formattedCode) => {
  if (!formattedCode) return '';
  return formattedCode.replace(/-/g, '');
};
