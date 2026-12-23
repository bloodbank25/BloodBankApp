// توحيد كتابة الأسماء للبحث: يتجاهل الفرق بين أ/إ/آ/ا و ة/ه و ى/ي والتشكيل والأرقام العربية
export const normalizeName = s => String(s ?? '').toLowerCase()
  .replace(/[\u064b-\u065f\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\s+/g, ' ').trim();
