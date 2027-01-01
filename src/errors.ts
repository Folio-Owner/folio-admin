import { t } from './i18n.ts'

const MESSAGES: Record<string, [ar: string, en: string]> = {
  not_admin: ['هذا الحساب لا يملك صلاحية الإدارة، أو انتهت جلسة التحقق بخطوتين. سجّل الدخول من جديد.', 'This account is not an administrator, or the two-step session has ended. Sign in again.'],
  bad_device: ['معرّف الجهاز غير صحيح. شكله الصحيح FL-XXXX-XXXX ولا يحتوي على 0 أو 1 أو I أو O.', 'The Device ID is not valid. It looks like FL-XXXX-XXXX and never contains 0, 1, I or O.'],
  device_not_found: ['هذا الجهاز غير موجود في السجلات.', 'This device is not in the records.'],
  device_has_license: ['هذا الجهاز لديه ترخيص بالفعل، ولا يمكن تنفيذ العملية عليه.', 'This device already has a license, so this can’t be done.'],
  device_other_shop: ['هذا الجهاز مسجل باسم مطبعة أخرى. غيّر مطبعته من صفحة الجهاز أولاً.', 'This device is registered to another shop. Change its shop on the device page first.'],
  same_device: ['الترخيص موجود على هذا الجهاز أصلاً.', 'The license is already on this device.'],
  shop_not_found: ['هذه المطبعة غير موجودة. اخترها من جديد.', 'This shop does not exist. Choose it again.'],
  license_not_found: ['هذا الترخيص غير موجود.', 'This license does not exist.'],
  license_not_on_device: ['هذا الترخيص غير مربوط بأي جهاز الآن.', 'This license is not on any device now.'],
  license_suspended: ['ترخيص هذا الجهاز موقوف. أعد تشغيله أولاً.', 'This device’s license is suspended. Reactivate it first.'],
  already_suspended: ['هذا الترخيص موقوف بالفعل.', 'This license is already suspended.'],
  not_suspended: ['هذا الترخيص يعمل وليس موقوفاً.', 'This license is working, not suspended.'],
  no_free_moves: ['استُخدمت النقلتان المجانيتان خلال آخر 365 يوماً. للمتابعة وافق على النقل الإضافي.', 'Both free transfers of the last 365 days are used. Approve an extra transfer to continue.'],
  bad_plan: ['اختر باقة صحيحة.', 'Choose a valid plan.'],
  bad_amount: ['المبلغ غير صحيح.', 'The amount is not valid.'],
  bad_currency: ['اختر العملة: دولار أو دينار.', 'Choose the currency: USD or IQD.'],
  bad_date: ['تاريخ الدفع غير صحيح، ولا يمكن أن يكون في المستقبل.', 'The payment date is not valid. It can’t be in the future.'],
  bad_hours: ['مدة التمديد غير صحيحة.', 'The extension length is not valid.'],
  trial_not_found: ['لم يبدأ هذا الجهاز تجربة، فلا يوجد ما يُمدَّد.', 'This device never started a trial, so there is nothing to extend.'],
  code_not_found: ['الكود غير موجود.', 'The code does not exist.'],
  code_invalid: ['الكود غير موجود.', 'The code does not exist.'],
  code_used: ['استخدم الزبون هذا الكود بالفعل. لإيقاف عمله أوقف الترخيص نفسه.', 'The customer already used this code. To stop it, suspend the license itself.'],
  code_void: ['هذا الكود ملغى بالفعل.', 'This code is already canceled.'],
  code_wrong_device: ['هذا الكود مخصص لجهاز آخر.', 'This code belongs to another device.'],
  payment_not_found: ['هذه الدفعة غير موجودة.', 'This payment does not exist.'],
  already_void: ['هذه الدفعة ملغاة بالفعل.', 'This payment is already voided.'],
  refund_too_large: ['المبلغ أكبر من المتبقي من هذه الدفعة.', 'The amount is more than what is left of this payment.'],
  has_refunds: ['أُرجع جزء من هذه الدفعة، فلا يمكن إلغاؤها. سجّل إرجاع الباقي بدلاً من ذلك.', 'Part of this payment was refunded, so it can’t be voided. Refund the rest instead.'],
  bad_version: ['رقم الإصدار غير صحيح. مثال صحيح: 1.0.1', 'The version number is not valid. Example: 1.0.1'],
  bad_url: ['رابط الملف غير صحيح. يجب أن يبدأ بـ https://', 'The file link is not valid. It must start with https://'],
  bad_signature: ['التوقيع غير صحيح. انسخه كاملاً من ملف ‎.sig', 'The signature is not valid. Copy all of the .sig file.'],
  bad_status: ['لا يمكن الانتقال إلى هذه الحالة.', 'This status change is not allowed.'],
  release_not_found: ['هذا الإصدار غير موجود.', 'This release does not exist.'],
  release_locked: ['وصل هذا الإصدار إلى أجهزة، فلا يمكن تغيير رابطه أو توقيعه. انشر إصداراً برقم أعلى.', 'Devices already received this release, so its link and signature are locked. Publish a higher version.'],
  text_too_long: ['النص طويل جداً. اختصره وحاول مرة أخرى.', 'The text is too long. Shorten it and try again.'],
  try_again: ['تغيّر الترخيص في هذه اللحظة. حدّث الصفحة وحاول مرة أخرى.', 'The license changed just now. Reload the page and try again.'],
  bad_request: ['البيانات المرسلة غير صحيحة. راجع الخانات وحاول مرة أخرى.', 'The data sent is not valid. Check the fields and try again.'],
  trial_used: ['انتهت الفترة التجريبية لهذا الجهاز.', 'This device’s trial is over.'],
  rate_limited: ['طلبات كثيرة خلال وقت قصير. انتظر قليلاً ثم حاول مرة أخرى.', 'Too many requests. Wait a moment and try again.'],
  server_error: ['حدث خطأ في السيرفر. حاول مرة أخرى بعد قليل.', 'The server had an error. Try again shortly.'],
  // Not from the server: made here.
  unknown_outcome: ['انقطع الاتصال قبل وصول الرد، وربما نُفّذت العملية. تأكد من السجل قبل أن تعيدها.', 'The connection dropped before the answer came, and the change may have been made. Check the log before repeating it.'],
  offline: ['تعذّر الاتصال بالسيرفر. تأكد من الإنترنت ثم حاول مرة أخرى.', 'Can’t reach the server. Check the internet connection and try again.'],
  session: ['انتهت الجلسة. سجّل الدخول من جديد.', 'The session has ended. Sign in again.'],
}

/** An error whose text is already written for the owner. */
export class UserError extends Error {}

export class AppError extends UserError {
  readonly code: string
  constructor(code: string) {
    const m = MESSAGES[code]
    super(m ? t(...m) : t(`تعذّر تنفيذ العملية (رمز الخطأ: ${code}).`, `This could not be done (error: ${code}).`))
    this.code = code
  }
}

export const errorText = (e: unknown) =>
  e instanceof UserError ? e.message : `${t('حدث خطأ غير متوقع:', 'Unexpected error:')} ${e instanceof Error ? e.message : String(e)}`
