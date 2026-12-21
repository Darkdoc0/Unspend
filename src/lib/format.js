export const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');

// Engine dates are 'YYYY-MM-DD', which parse as UTC; format in UTC so the day never shifts.
export const shortDate = (iso) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export const daysUntil = (iso) => {
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((new Date(iso).getTime() - today) / 86400000);
};
