/** Maps Supabase Auth error text to a localized, user-safe message. */
export function authErrorMessage(raw: string, ar: boolean): string {
  const text = raw.toLowerCase();
  if (!text || /fetch|network|failed to/.test(text)) {
    return ar ? 'تعذّر الاتصال الآن. حاول مرة أخرى بعد قليل.' : 'Service unavailable right now. Try again in a moment.';
  }
  if (text.includes('invalid login credentials')) return ar ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' : 'Invalid email or password.';
  if (text.includes('email not confirmed')) return ar ? 'أكّد بريدك الإلكتروني أولًا من الرسالة التي وصلتك.' : 'Confirm your email first using the message we sent you.';
  if (text.includes('already registered')) return ar ? 'هذا البريد مسجّل بالفعل. جرّب تسجيل الدخول.' : 'This email is already registered. Try signing in.';
  if (text.includes('password') && /(least|short|weak|characters)/.test(text)) return ar ? 'كلمة المرور ضعيفة. استخدم 8 أحرف على الأقل.' : 'Password is too weak. Use at least 8 characters.';
  if (text.includes('rate limit') || text.includes('too many') || text.includes('seconds')) return ar ? 'محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.' : 'Too many attempts. Wait a moment and try again.';
  if (text.includes('sending') && text.includes('email')) return ar ? 'تعذّر إرسال البريد الإلكتروني الآن. حاول لاحقًا أو تواصل معنا.' : 'We could not send the email right now. Try later or contact us.';
  return ar ? 'حدث خطأ. حاول مرة أخرى.' : 'Something went wrong. Please try again.';
}
