// Public, informational product sheets only. Exact model facts are derived from
// Saba finished-goods titles with final production receipts or whole-product
// manufacturing formulas. No client names, internal codes, financial data,
// GTIN/IRC, approvals, stock, price, packaging counts or orderable records here.
export const originalMeditoosIds=Object.freeze([2078033,2078046,2078074,2078084,2078097,2078103,2078107,2078110,2078115,2078798,2078814,2078834,2078884,2078890,2078894,2078895,2078897,2078915,2078923,2078929,2079100,2079172,2079195])
export const isOriginalMeditoos=id=>originalMeditoosIds.includes(Number(id))
const worn='پوشاک یکبار مصرف',linen='منسوجات و شان',textile='البسه پارچه‌ای',bags='کیف بیمار',other='سایر محصولات'
const sizeVariants=['M','L','XL','XXL','85']
export const additionalProductionProducts=Object.freeze([
 {slug:'surgeon-cap',name:'کلاه جراح',group:worn,variants:['آبی نفتی · گرماژ ۳۸'],summary:'مدل کلاه جراح آبی نفتی با گرماژ ثبت‌شده ۳۸.'},
 {slug:'large-fenestrated-drape',name:'شان پرفوره ۱۵۰ × ۱۵۰',group:linen,variants:['آبی نفتی · دولایه · گرماژ ۳۸ · پرفوره ۳۰ سانت'],summary:'شان با ابعاد اسمی ۱۵۰ × ۱۵۰ سانتی‌متر و پرفوره ۳۰ سانتی‌متر.'},
 {slug:'elastic-sheet-80-220',name:'ملحفه کشدار ۸۰ × ۲۲۰',group:linen,variants:['سفید · گرماژ ۲۵'],summary:'ملحفه کشدار با ابعاد اسمی ۸۰ × ۲۲۰ سانتی‌متر.'},
 {slug:'sheet-roll',name:'رول ملحفه',group:linen,variants:['گرماژ ۱۷ · عرض ۶۰ · طول ۱٫۸ · مدل ۱۰ عددی'],summary:'مقادیر عرض ۶۰ و طول ۱٫۸ مطابق عنوان ثبت‌شده مدل هستند؛ تعداد در بسته مادر و جزئیات واحد طول نیازمند تأیید است.'},
 {slug:'toilet-cover',name:'کاور توالت فرنگی',group:other,variants:['خودرنگ · گرماژ ۲۵'],summary:'کاور توالت فرنگی خودرنگ؛ ابعاد و جزئیات بسته‌بندی هنوز در برگه معرفی تکمیل نشده‌اند.'},
 {slug:'patient-trousers',name:'شلوار بیمار (اجزای پوشاک)',group:worn,variants:['مدل بیمار · آبی نفتی · گرماژ ۳۸','مدل MRI · آبی نفتی · گرماژ ۲۵'],summary:'مدل‌های شلوار ثبت‌شده در تولید؛ این بخش معرفی اجزای پوشاک است، نه عرضه تکی. عنوان MRI به‌تنهایی تأیید سازگاری با محیط MRI نیست.'},
 {slug:'gown-cap-set-120',name:'ست گان و کلاه بیمار مدل ۱۲۰',group:worn,variants:['آبی نفتی · گرماژ ۳۸ · مدل ۱۲۰'],summary:'ست شامل گان و کلاه بیمار با شناسه مدل ۱۲۰ در عنوان ثبت‌شده. عدد ۱۲۰ به‌عنوان نام مدل نمایش داده شده، نه اندازه یا تعداد بسته.'},
 {slug:'gown-cap-trousers-mri',name:'ست گان، کلاه و شلوار مدل MRI',group:worn,variants:['آبی نفتی · گرماژ ۳۸','آبی نفتی · گرماژهای ۲۵ و ۳۸'],summary:'دو ترکیب ثبت‌شده در تولید؛ نام MRI تأیید خاصیت یا سازگاری بالینی با محیط MRI نیست.'},
 {slug:'gown-trousers-mri',name:'ست گان و شلوار مدل MRI',group:worn,variants:['آبی نفتی · گرماژهای ۲۵ و ۳۸'],summary:'ست گان و شلوار، بدون انتساب اجزای اضافه. نام MRI به‌تنهایی تأیید سازگاری بالینی نیست.'},
 {slug:'patient-set-other-variants',name:'گونه‌های دیگر ست گان، کلاه و شلوار بیمار',group:worn,variants:['صورتی · گرماژ ۳۸','آبی نفتی · گرماژ ۳۸ · مدل 2XI'],summary:'دو گونه تکمیلی در فهرست تولید؛ عبارت 2XI مطابق عنوان ثبت‌شده است و اندازه واقعی آن نیازمند تأیید.',relatedOriginal:2078834},
 {slug:'cloth-nursing-shirt',name:'پیراهن شیردهی پارچه‌ای',group:textile,variants:['چهارخانه صورتی · اندازه نامشخص','چهارخانه صورتی · L','چهارخانه صورتی · XL'],summary:'پیراهن شیردهی طرح چهارخانه صورتی؛ اندازه‌های L و XL نیز در فهرست تولید ثبت شده‌اند.'},
 {slug:'cloth-women-patient',name:'لباس پارچه‌ای بیمار زنانه مدل بهاره',group:textile,variants:sizeVariants.map(s=>'اندازه '+s),summary:'مدل بهاره زنانه با اندازه‌های درج‌شده M، L، XL، XXL و ۸۵. ابعاد دقیق هر سایز و رنگ نهایی نیازمند تأیید است.'},
 {slug:'cloth-men-patient',name:'لباس پارچه‌ای بیمار مردانه مدل فیروزه',group:textile,photos:Object.freeze([Object.freeze({url:'/media/products/cloth-men-patient-blue-checkered-xxl.webp',caption:'لباس مردانه چهارخانه آبی، سایز XXL'})]),variants:sizeVariants.map(s=>'اندازه '+s),summary:'مدل فیروزه مردانه با اندازه‌های درج‌شده M، L، XL، XXL و ۸۵. «فیروزه» نام مدل در فهرست فعلی است؛ رنگ و ابعاد دقیق هنگام تکمیل کاتالوگ تأیید می‌شوند.'},
 {slug:'ivf-patient-bag',name:'کیف بیمار مدل IVF',group:bags,variants:['مدل IVF · رنگ نامشخص','مدل IVF · ملانژ'],summary:'دو گونه ثبت‌شده کیف بیمار مدل IVF و مدل ملانژ؛ جنس، ابعاد و لوازم همراه هنوز تأیید نشده‌اند.'},
 {slug:'grey-patient-bag',name:'کیف بیمار طوسی',group:bags,variants:['طوسی'],summary:'مدل کیف بیمار طوسی؛ ابعاد، جنس و جزئیات داخل کیف نیازمند تکمیل کاتالوگ است.'},
 {slug:'leather-style-patient-bag',name:'کیف بیمار طرح چرمی',group:bags,photos:Object.freeze([Object.freeze({url:'/media/products/patient-bag-beige-edited.webp',caption:'نمونه رنگ نسکافه‌ای؛ نمای بیرون و داخل کیف',edited:true})]),variants:['مدل مردانه · کرم','مدل زنانه · صورتی'],summary:'کیف‌های طرح چرمی در دو رنگ و مدل ثبت‌شده؛ جنس دقیق، ابعاد و جزئیات داخل کیف باید در کاتالوگ نهایی تأیید شوند.'}
].map(p=>Object.freeze({...p,variants:Object.freeze(p.variants),informationalOnly:true})))
export const additionalProductGroups=Object.freeze([...new Set(additionalProductionProducts.map(p=>p.group))])
export function additionalProductBySlug(slug){return typeof slug==='string'?additionalProductionProducts.find(p=>p.slug===slug)||null:null}
const normalize=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)&15)).replace(/٫/g,'.').replace(/[‌ـ]/g,' ').replace(/[^\p{L}\p{N}.]+/gu,' ').trim()
export function searchAdditionalProducts(query='',group=''){
 const terms=normalize(query).split(/\s+/).filter(Boolean).slice(0,20)
 return additionalProductionProducts.filter(p=>(!group||p.group===group)&&(!terms.length||p.variants.some(v=>{
  const normalized=normalize(p.name+' '+p.group+' '+v)
  const words=normalized.split(/\s+/)
  return terms.every(t=>/\d/.test(t)||/^[a-z]+$/.test(t)?words.includes(t):normalized.includes(t))
 })))
}
