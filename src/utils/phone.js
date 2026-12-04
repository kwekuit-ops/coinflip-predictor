// Helpers to convert phone <-> synthetic email for Supabase email+password auth
const DOMAIN = 'coinflip.app';

export const phoneToEmail = (phone) => {
  const cleaned = String(phone || '').replace(/[^\d+]/g, '').replace(/^\+/, '00');
  return `p_${cleaned}@${DOMAIN}`;
};

export const emailToPhone = (email) => {
  if (!email || !email.endsWith(`@${DOMAIN}`)) return email;
  return email.replace(`@${DOMAIN}`, '').replace(/^p_/, '').replace(/^00/, '+');
};
